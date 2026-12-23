# Storybook Feel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every book in three warm steps (Who's it for → Make it theirs → Read it), filled in from a ready-made template, with AI rewriting the words when a key is set.

**Architecture:** Templates are typed data in `shared/bookTemplates.ts`; a pure `fillTemplate` builds pages (name filled in, uploads placed into slots). A new owner-only `books.makeFromTemplate` stores those pages (and, with an AI key, rewrites the words via the existing metered AI). A new `/create/:flow` page (`MakeBook.tsx`) replaces the designer-first flow; the old flow moves to `/edit/:flow` behind "Edit pages".

**Tech Stack:** React 19, Vite, Tailwind 4, tRPC 11, Drizzle/MySQL, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-storybook-feel-design.md`

## Global Constraints
- Additive migration only (`ADD` columns); never drop/recreate tables; never `pnpm db:push` on a real DB.
- AI never receives images, file names or storage keys: only first name, age, look, template id/voice, page texts, parent notes.
- AI goes through `runMeteredAi(ownerId, "final polish", { model: "gpt-5-mini", maxCompletionTokens: 1400, requestUnits: 1 }, …)`.
- No key, AI error or bad AI output → template text with the name filled in. A book is never left blank.
- Owner-only (`getBookForOwner`); books with the print desk (`isWithPrintDesk`) refuse changes with `PRINT_DESK_LOCKED_MESSAGE`.
- Drawings (`assetKind: "illustration"`) are never cropped.
- Our own look and characters; nothing copied from Wonderbly.

## Review Focus
- Name with apostrophes/accents/emoji ("Zoë", "D'Arcy") → appears verbatim, no broken text. Test in Task 1.
- More uploads than slots → extras go on added photo pages, none dropped; fewer → empty slots say "Add a photo". Test in Task 1.
- AI returns wrong page count / overlong text / invalid JSON → template text used, no error to parent. Test in Task 2.
- Remaking a book that already has pages → only after the parent confirms; the server needs `replace: true`. Test in Task 2.
- Another user's bookId → NOT_FOUND. Test in Task 2.

---

### Task 1: Templates and the fill engine

**Files:** Create `shared/bookTemplates.ts`, `server/bookTemplates.test.ts`

**Interfaces — Produces:**
```ts
export type BookFlow = "album" | "storybook" | "occasion";
export type Slot = { kind: "photo" | "drawing"; shape: "wide" | "tall" | "square" };
export type TemplatePage = { text: string; slots: Slot[]; layout: "full image" | "two-up" | "story spread" | "collage" | "dedication" };
export type BookTemplate = { id: string; flow: BookFlow; occasion?: string; title: string; blurb: string; voice: string; coverTitle: string; pages: TemplatePage[] };
export type Child = { name: string; age?: number | null; look?: string | null; audience?: "boy" | "girl" | "both" };
export type Upload = { id: number; fileName: string; assetKind: string; width: number | null; height: number | null };
export type MadePage = { layout: TemplatePage["layout"]; text: string; slots: Array<Slot & { assetId: number | null; label: string }> };
export const BOOK_TEMPLATES: BookTemplate[];
export function templatesFor(flow: BookFlow, occasion?: string): BookTemplate[];
export function getTemplate(id: string): BookTemplate | undefined;
export function personalise(text: string, child: Child): string; // {name} {age} {they} {their} {them}
export function fillTemplate(template: BookTemplate, child: Child, uploads: Upload[]): MadePage[];
```
Templates: album `album-first-year`, `album-summer-holiday`; storybook `story-bedtime`, `story-adventure`, `story-friendship`; occasion `occasion-newborn`, `occasion-new-sibling`, `occasion-big-bro-sis`, `occasion-birthday`, `occasion-bedtime` (occasion values match `occasionOptions`). 6–10 pages each, warm original wording with `{name}`.

- [ ] Write tests: `personalise` fills name/age/pronouns (they/them for "both"); "Zoë" and "D'Arcy" verbatim; every template id unique and every `{token}` known; `fillTemplate` places uploads in order, wide photos (w/h ≥ 1.2) prefer `wide` slots, drawings only into `drawing` slots (storybooks), extras create added `collage` pages so none are dropped, empty slots get `assetId: null, label: "Add a photo"`.
- [ ] Run `pnpm exec vitest run server/bookTemplates.test.ts` → FAIL.
- [ ] Implement; run → PASS. Commit.

### Task 2: Server: make a book from a template

**Files:** Modify `drizzle/schema.ts` (books: `templateId varchar(60)` nullable, `characterAge int` nullable), generated `drizzle/0020_*.sql`; Modify `server/routers/books.ts`; Create `server/bookWriter.ts`, `server/make-from-template.test.ts`.

**Interfaces — Consumes:** Task 1. **Produces:**
```ts
// server/bookWriter.ts
export function aiWritingAvailable(): boolean; // !!ENV.openaiApiKey
export function parseRewrite(content: string, expected: number): string[] | null; // null if invalid / wrong count / any text > 600 chars
export async function rewriteWithAi(ownerId: number, template: BookTemplate, child: Child, texts: string[], notes: string): Promise<string[]>; // falls back to texts on any failure
// tRPC (bookRouter)
makeFromTemplate: { bookId, templateId, characterName (1–60), characterAge? (0–120), characterLook?, notes? (≤600), replace?: boolean } → { pages: number; aiWritten: boolean }
rewritePage: { bookId, pageId, notes? } → { text: string; aiWritten: boolean }
writingStatus: query → { aiAvailable: boolean }
```
`makeFromTemplate`: owner + not locked; if pages exist and `!replace` → CONFLICT "This book already has pages."; else delete this book's pages (transaction) and insert one `bookPages` row per `MadePage` with content `{ blocks, placement, made: { templateId, text } }`, where blocks = image blocks (`assetId`, `label`) + one text block; also set books.templateId/characterName/characterAge/characterLook/title (template `coverTitle` personalised, only if the title is still a sample). `getProtectedPreview` adds `templateId`, `characterAge`.

- [ ] Write tests (mock db/llm like `server/print-lock.test.ts`): no key → pages use template text, `aiWritten:false`, LLM not called; key + valid JSON → AI texts used; key + wrong count/invalid JSON/LLM throws → template text, no throw; existing pages without `replace` → CONFLICT, with → replaced; other owner → NOT_FOUND; locked → CONFLICT; LLM prompt contains no file name/"private-books".
- [ ] Run → FAIL. Implement; generate migration (`pnpm exec drizzle-kit generate --name book_template`), check it only ADDs. Run → PASS. Commit.

### Task 3: Our characters and the new look

**Files:** Create `client/src/components/StoryCharacter.tsx`; Modify `client/src/index.css` (add `--font-story`, palette tokens), `client/index.html` font link if needed.
**Produces:** `export default function StoryCharacter({ look, audience, size, skin }: { look?: string | null; audience?: string; size?: number; skin?: 1|2|3|4|5|6 }): JSX.Element` — original flat SVG child; look adds freckles / curls / braids / glasses / explorer hat; `role="img"` with an aria-label.
- [ ] Build; verify visually in the browser (Task 5). Commit with Task 4.

### Task 4: Home: "Who's this book for?"

**Files:** Modify `client/src/pages/Home.tsx`.
Hero: "Who's this book for?" + one line; three big cards (Photo album / Storybook / Occasion book) each with a character, one-line promise and "Make theirs" → `/create/<flow>`; occasion chips → `/create/occasion?occasion=…`; a three-step strip (Who's it for · Make it theirs · Read it); keep finishes section. Pass `pnpm check`. Commit.

### Task 5: The three-step maker

**Files:** Create `client/src/pages/MakeBook.tsx`, `client/src/components/BookReader.tsx`; Modify `client/src/App.tsx` (`/create/:flow` → MakeBook, `/edit/:flow` → CreateBook), `client/src/pages/CreateBook.tsx` (internal links/`?book=` reopen keep working under `/edit`), `client/src/pages/MyBooks.tsx` ("Open" → `/create/<flow>?book=id`).
- Step 1 Who's it for: first name (required), age, look (StoryCharacter preview), audience; occasion picker for occasion books.
- Step 2 Make it theirs: template cards from `templatesFor`; uploads (albums: photos, storybooks: drawings) reusing `assets.upload`; dedication; cover colour, finish, A4/A3; "Make my book" → `books.create`/`update` then `makeFromTemplate` (if pages exist, confirm "Start again from this template? Your current pages will be replaced." then `replace:true`).
- Step 3 Read it: `BookReader` flips through stored pages (cover, dedication, pages) showing text and slots (label + low-res badge via `blockResolutionWarning`); per page "Change the words" (textarea → `updatePage`) and "Write this page again" (`rewritePage`, shown only when `writingStatus.aiAvailable`, else a note "Writing help needs an AI key; the template words are used."); "Edit pages" → `/edit/<flow>?book=id`; existing checks + confirmation + "Send to the print desk".
- [ ] Check in the browser on the demo: album with small/large photos, storybook with a drawing, occasion birthday with no uploads; no console errors. Commit.

### Task 6: Verify and ship
- [ ] `pnpm check`, `pnpm test`, `pnpm build` all pass.
- [ ] Rebuild `~/Memorybook Demo` app from the branch, `drizzle-kit migrate` on its DB (additive), restart, test the three flows.
- [ ] Commit on `claude/storybook-feel`.
