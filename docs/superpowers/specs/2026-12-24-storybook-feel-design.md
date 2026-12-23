# Storybook feel: AI-filled books from templates

Status: approved by the owner ("run it"), 2026-12-24.

## Intent
Keep the three book types (photo album, storybook, occasion book) but make making one feel like a
personalised-gift shop such as Wonderbly: a few quick, warm steps where the child is the hero, the
book fills itself in from a ready-made template, and the parent reads the finished book before
sending it. Today the create flow reads as a design tool (block editor first) and occasion books
have no story at all.

## Goals
- Home opens on "Who's this book for?" with three big, warm book cards and our own drawn characters.
- Every book is made in three steps: **Who's it for** → **Make it theirs** → **Read it**.
- Choosing a template gives a complete, readable book immediately (no empty pages).
- AI rewrites the template's words for this child, in the template's voice; any page can be edited
  or "written again".
- Works with no AI key (the local demo): the template's own text with the name filled in.

## Non-goals
- No image generation, no new external services, no payments.
- No change to encryption, ownership checks, the print-desk lock, collaboration or family review.
- The block editor is kept, not rebuilt; it moves behind "Edit pages".

## Anti-goals (failure even if it works)
- Copying Wonderbly's art, characters, wording, colours or logo. We make our own look.
- Sending photos or drawings to the AI. The AI sees only the child's name/age/look, the template,
  the page count and the parent's own notes.
- An AI failure or missing key leaving a parent with a blank or broken book.
- Children's drawings being cropped.

## Constraints
- React 19 + Vite + tRPC + Drizzle/MySQL; additive migrations only.
- AI calls go through the existing metered `runMeteredAi` / credits (gpt-5-mini), rate limits apply.
- Owner-only on the server for every new procedure; locked books (with the print desk) can't change.
- Plain, warm copy; accessible (labels, contrast, keyboard).

## Approaches considered
1. **Templates as data + AI rewrite of the words (chosen).** Each template is a typed definition
   (pages with text and photo/drawing slots) shipped in code. Filling = put the name into the text,
   place uploads into slots by rule, then optionally ask the AI to rewrite the text. Predictable,
   works offline, cheap, testable.
2. AI writes the whole book from scratch. More "magic", but unpredictable length/layout, nothing
   without a key, and costly. Rejected: fails the demo and the no-blank-book anti-goal.
3. Pre-written books only (no AI). Simplest, but the owner asked for AI-powered creation.

## The design as agreed
- **Home**: "Who's this book for?" hero, three cards (Photo album, Storybook, Occasion book) with
  our own SVG characters; soft palette, playful headings; occasion picks; the 3D shelf stays on My Books.
- **Step 1 Who's it for**: first name, age, character look (existing options: freckles, curls,
  braids, glasses, adventurer) drawn live as our own character.
- **Step 2 Make it theirs**: pick a template (albums e.g. "Our first year", "Summer holiday";
  storybooks by theme; occasion books by occasion), add photos/drawings (storybooks, albums),
  write a dedication, choose cover.
- **Step 3 Read it**: the book is generated and shown as pages to flip; each page has "Change the
  words" and "Write this page again"; then the existing checks and "Send to the print desk".
- **AI** writes words only, in the template's voice, from name/age/look/notes; never images.
  Photos fill slots in upload order; wide photos prefer wide slots (we store pixel sizes);
  drawings are always shown whole.
- **No key**: template text with the name filled in; "Write this page again" is hidden/disabled
  with a plain note.
- **Edit pages** opens the existing block editor on the generated pages.

## Left to the builder
Template wording and count (at least 2 album, 3 storybook themes, 5 occasions), the exact palette
and type within the brand's warm direction, how pages are stored (reuse `bookPages.content` JSON),
and the character drawings.
