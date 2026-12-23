import { TRPCError } from "@trpc/server";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { bookAssets, bookPages, books, notifications, orders, pageRevisionHistory, storyAlternatives } from "../../drizzle/schema";
import { ASSET_KINDS, BOOK_TYPES, ORDER_STATUSES, PRINT_DESK_LOCKED_MESSAGE, isWithPrintDesk } from "../bookTypes";
import { canEditBook, getBookAccess, getBookForOwner, getBookPageCount, getBookPages, getBooksForOwner, getPrivateAssetSummaries, getStoryAlternativesForOwner } from "../books";
import { getDb } from "../db";
import { encryptPrivateAsset } from "../assetCrypto";
import { readImageDimensions } from "../imageDimensions";
import { aiWritingAvailable, rewriteWithAi } from "../bookWriter";
import { fillTemplate, getTemplate, personalise, type BookFlow, type Child, type MadePage } from "../../shared/bookTemplates";
import { storagePut } from "../storage";
import { invokeLLM } from "../_core/llm";
import { protectedProcedure, router, rateLimit } from "../_core/trpc";
import { aiBurstLimit, rethrowAsFriendly, runMeteredAi } from "./liv";

const safeBookInput = z.object({
  bookType: z.enum(BOOK_TYPES),
  title: z.string().trim().min(1).max(90),
  audience: z.enum(["boy", "girl", "both"]).default("both"),
  coverStyle: z.enum(["canvas", "leather", "special"]).optional(),
  coverColor: z.enum(["ivory", "navy", "forest", "burgundy", "charcoal"]).optional(),
  coverDate: z.string().trim().max(40).optional(),
  printSize: z.enum(["A3", "A4"]).default("A4"),
  paperFinish: z.enum(["matte", "lustre"]).default("matte"),
  coverLayout: z.enum(["classic", "photo window", "type-led"]).default("classic"),
  dedication: z.string().trim().max(280).optional(),
  characterName: z.string().trim().max(60).optional(),
  characterLook: z.enum(["freckles", "curls", "braids", "glasses", "adventurer"]).optional(),
});

export const MAX_PAGES_PER_BOOK = 100;
export const MAX_ASSETS_PER_BOOK = 300;

/** Checks the file's first bytes, so a renamed file can't pass as an image. */
export function matchesImageSignature(bytes: Buffer, mimeType: string) {
  if (mimeType === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") return bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === "image/webp") return bytes.length > 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
  return false;
}

function hidePrivateAssetDetails(asset: { id: number; fileName: string; assetKind: string; width: number | null; height: number | null; createdAt: Date }) {
  // Pixel size only, for print-resolution warnings; never storage keys or URLs.
  return { id: asset.id, fileName: asset.fileName, assetKind: asset.assetKind, width: asset.width, height: asset.height, createdAt: asset.createdAt };
}

export { encryptPrivateAsset } from "../assetCrypto";

function escapeSvgText(value: string) {
  return value.replace(/[&<>'"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&apos;", '"': "&quot;" }[character] ?? character));
}

export function createProtectedFrame(input: { title: string; dedication: string | null; bookType: string; coverColor: string | null; page: number; pageCount: number; assetCount: number }) {
  const background: Record<string, string> = { ivory: "#ead9bd", navy: "#2d405a", forest: "#466853", burgundy: "#743d47", charcoal: "#424443" };
  const fill = background[input.coverColor ?? "ivory"] ?? background.ivory;
  const title = escapeSvgText(input.page === 1 ? input.title : input.dedication || "With love, always.");
  const kind = escapeSvgText(input.bookType.charAt(0).toUpperCase() + input.bookType.slice(1));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="#fffaf1"/><rect x="50" y="35" width="700" height="530" rx="26" fill="${fill}"/><rect x="76" y="61" width="648" height="478" rx="17" fill="none" stroke="#ffffff" stroke-opacity=".42"/><text x="400" y="140" text-anchor="middle" fill="#ffffff" fill-opacity=".76" font-family="Arial, sans-serif" font-size="17" letter-spacing="3">${kind}</text><text x="400" y="310" text-anchor="middle" fill="#ffffff" font-family="Georgia, serif" font-size="48">${title}</text><text x="400" y="364" text-anchor="middle" fill="#ffffff" fill-opacity=".76" font-family="Arial, sans-serif" font-size="16">Page ${input.page} of ${Math.max(2, input.pageCount + 2)}</text><g transform="rotate(-24 400 300)"><text x="400" y="300" text-anchor="middle" fill="#ffffff" fill-opacity=".4" font-family="Arial, sans-serif" font-size="32" font-weight="700" letter-spacing="7">MEMORYBOOK PREVIEW</text></g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const storySuggestionSchema = z.object({
  title: z.string().min(1).max(90),
  story: z.string().min(80).max(1200),
  pageMoments: z.array(z.string().min(1).max(120)).min(3).max(4),
});

export function parseStorySuggestion(content: string) {
  return storySuggestionSchema.parse(JSON.parse(content));
}

export function parseSavedStoryMoments(content: string) {
  return z.array(z.string().min(1).max(120)).min(3).max(4).parse(JSON.parse(content));
}

export function hydrateStoryAlternative(alternative: { id: number; theme: string; title: string; story: string; pageMoments: string; createdAt: Date }) {
  return { id: alternative.id, theme: alternative.theme, title: alternative.title, story: alternative.story, pageMoments: parseSavedStoryMoments(alternative.pageMoments), createdAt: alternative.createdAt };
}

const SAMPLE_TITLES = ["The year we loved", "A story for you", "A book made just for you", ""];

export function flowForBookType(bookType: string): BookFlow {
  return bookType === "photo album" ? "album" : bookType === "children's storybook" ? "storybook" : "occasion";
}

type PageBlock = { id: string; kind: "image" | "text"; label: string; content: string; assetId?: number };

/** Stores a made page in the same JSON shape the page editor reads. */
export function madePageContent(made: MadePage, index: number, templateId: string) {
  const blocks: PageBlock[] = [
    ...made.slots.map((slot, slotIndex) => ({ id: `made-${index}-${slotIndex}`, kind: "image" as const, label: slot.label, content: "", ...(slot.assetId ? { assetId: slot.assetId } : {}) })),
    { id: `made-${index}-text`, kind: "text", label: "Words", content: made.text },
  ];
  return JSON.stringify({ blocks, placement: made.layout, made: { templateId, slots: made.slots.map(({ kind, shape }) => ({ kind, shape })) } });
}

const makeInput = z.object({
  bookId: z.number().int().positive(),
  templateId: z.string().trim().min(1).max(60),
  characterName: z.string().trim().min(1).max(60),
  characterAge: z.number().int().min(0).max(120).nullish(),
  characterLook: z.enum(["freckles", "curls", "braids", "glasses", "adventurer"]).nullish(),
  audience: z.enum(["boy", "girl", "both"]).optional(),
  notes: z.string().trim().max(600).optional(),
  replace: z.boolean().optional(),
});

export const bookRouter = router({
  writingStatus: protectedProcedure.query(() => ({ aiAvailable: aiWritingAvailable() })),

  makeFromTemplate: protectedProcedure.use(aiBurstLimit()).input(makeInput).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND", message: "This memory book was not found." });
    if (isWithPrintDesk(book.status)) throw new TRPCError({ code: "CONFLICT", message: PRINT_DESK_LOCKED_MESSAGE });
    const template = getTemplate(input.templateId);
    if (!template || template.flow !== flowForBookType(book.bookType)) throw new TRPCError({ code: "BAD_REQUEST", message: "That template doesn't fit this kind of book." });
    const existing = await getBookPages(book.id);
    if (existing.length && !input.replace) throw new TRPCError({ code: "CONFLICT", message: "This book already has pages. Start again to replace them." });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection is unavailable." });
    const child: Child = { name: input.characterName, age: input.characterAge ?? null, look: input.characterLook ?? null, audience: input.audience ?? book.audience };
    // Occasion books are illustrated for the child; a reference photo for the artist isn't printed.
    const uploads = template.flow === "occasion" ? [] : await getPrivateAssetSummaries(book.id, ctx.user.id);
    const made = fillTemplate(template, child, uploads);
    const written = await rewriteWithAi(ctx.user.id, template, child, made.map(page => page.text), input.notes ?? "");
    made.forEach((page, index) => { page.text = written.texts[index] ?? page.text; });
    const actorName = ctx.user.name ?? "Book owner";
    await db.transaction(async tx => {
      await tx.update(books).set({
        templateId: template.id, characterName: child.name, characterAge: child.age ?? null, characterLook: child.look as never ?? null, audience: child.audience ?? "both",
        ...(SAMPLE_TITLES.includes(book.title.trim()) ? { title: personalise(template.coverTitle, child).slice(0, 90) } : {}),
      }).where(and(eq(books.id, book.id), eq(books.ownerId, ctx.user.id)));
      for (let index = 0; index < made.length; index += 1) {
        const page = made[index];
        const content = madePageContent(page, index, template.id);
        const previous = existing[index];
        if (previous) {
          await tx.update(bookPages).set({ layout: page.layout, content }).where(eq(bookPages.id, previous.id));
          await tx.insert(pageRevisionHistory).values({ bookId: book.id, pageId: previous.id, actorUserId: ctx.user.id, actorName, action: "updated", layout: page.layout, contentSnapshot: content });
        } else {
          const [result] = await tx.insert(bookPages).values({ bookId: book.id, pageNumber: index + 1, layout: page.layout, content });
          await tx.insert(pageRevisionHistory).values({ bookId: book.id, pageId: Number(result.insertId), actorUserId: ctx.user.id, actorName, action: "created", layout: page.layout, contentSnapshot: content });
        }
      }
    });
    return { pages: made.length, aiWritten: written.aiWritten, keptPages: Math.max(0, existing.length - made.length) };
  }),

  rewritePage: protectedProcedure.use(aiBurstLimit()).input(z.object({ bookId: z.number().int().positive(), pageId: z.number().int().positive(), notes: z.string().trim().max(600).optional() })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND", message: "This memory book was not found." });
    if (isWithPrintDesk(book.status)) throw new TRPCError({ code: "CONFLICT", message: PRINT_DESK_LOCKED_MESSAGE });
    if (!aiWritingAvailable()) throw new TRPCError({ code: "BAD_REQUEST", message: "Writing help isn't set up here, so the template's words are used. You can still change them yourself." });
    const page = (await getBookPages(book.id)).find(candidate => candidate.id === input.pageId);
    if (!page) throw new TRPCError({ code: "NOT_FOUND", message: "This page was not found." });
    const template = getTemplate(book.templateId ?? "");
    if (!template) throw new TRPCError({ code: "BAD_REQUEST", message: "Only pages made from a template can be written again." });
    let content: { blocks?: PageBlock[] } & Record<string, unknown>;
    try { content = JSON.parse(page.content); } catch { throw new TRPCError({ code: "BAD_REQUEST", message: "This page can't be read." }); }
    const blocks = content.blocks ?? [];
    const textBlock = blocks.find(block => block.kind === "text");
    if (!textBlock) throw new TRPCError({ code: "BAD_REQUEST", message: "This page has no words to write again." });
    const child: Child = { name: book.characterName ?? "the child", age: book.characterAge, look: book.characterLook, audience: book.audience };
    const written = await rewriteWithAi(ctx.user.id, template, child, [textBlock.content], input.notes ?? "");
    if (!written.aiWritten) return { text: textBlock.content, aiWritten: false };
    textBlock.content = written.texts[0];
    const nextContent = JSON.stringify({ ...content, blocks });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    await db.transaction(async tx => {
      await tx.update(bookPages).set({ content: nextContent }).where(eq(bookPages.id, page.id));
      await tx.insert(pageRevisionHistory).values({ bookId: book.id, pageId: page.id, actorUserId: ctx.user.id, actorName: ctx.user.name ?? "Book owner", action: "updated", layout: page.layout, contentSnapshot: nextContent });
    });
    return { text: written.texts[0], aiWritten: true };
  }),

  list: protectedProcedure.query(({ ctx }) => getBooksForOwner(ctx.user.id)),

  create: protectedProcedure.input(safeBookInput).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection is unavailable." });
    const [result] = await db.insert(books).values({ ownerId: ctx.user.id, ...input, status: "draft" });
    return { id: Number(result.insertId) };
  }),

  getProtectedPreview: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND", message: "This memory book was not found." });
    const [pageCount, assets, pages] = await Promise.all([getBookPageCount(book.id), getPrivateAssetSummaries(book.id, ctx.user.id), getBookPages(book.id)]);
    return {
      book: {
        id: book.id,
        bookType: book.bookType,
        title: book.title,
        dedication: book.dedication,
        coverStyle: book.coverStyle,
        coverColor: book.coverColor,
        coverDate: book.coverDate,
        coverLayout: book.coverLayout,
        printSize: book.printSize,
        paperFinish: book.paperFinish,
        status: book.status,
        characterName: book.characterName,
        characterAge: book.characterAge,
        characterLook: book.characterLook,
        audience: book.audience,
        templateId: book.templateId,
      },
      pageCount,
      pages: pages.map(page => ({ pageNumber: page.pageNumber, layout: page.layout, content: page.content })),
      assets: assets.map(hidePrivateAssetDetails),
      protection: { sourceAssetsExposed: false, watermarkRequired: true, paymentConfirmed: false },
    };
  }),

  protectedPreviewFrame: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), page: z.number().int().min(1).max(99) })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND", message: "This memory book was not found." });
    const [pageCount, assets] = await Promise.all([getBookPageCount(book.id), getPrivateAssetSummaries(book.id, ctx.user.id)]);
    return {
      page: input.page,
      pageCount: Math.max(2, pageCount + 2),
      frameDataUri: createProtectedFrame({ title: book.title, dedication: book.dedication, bookType: book.bookType, coverColor: book.coverColor, page: input.page, pageCount, assetCount: assets.length }),
      protection: { serverRenderedWatermark: true, rawAssetsIncluded: false },
    };
  }),

  suggestStory: protectedProcedure.use(aiBurstLimit()).input(z.object({
    bookId: z.number().int().positive(),
    theme: z.enum(["bedtime", "adventure", "friendship", "family celebration", "new beginnings"]),
    photoNotes: z.string().trim().max(1000).default(""),
    characterName: z.string().trim().max(60).optional(),
    storyStart: z.string().trim().max(600).optional(),
  })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND", message: "Only the book owner can request a story suggestion." });
    const assets = await getPrivateAssetSummaries(book.id, ctx.user.id);
    const assetSummary = assets.length ? `${assets.length} private ${assets.map(asset => asset.assetKind).join(", ")} asset(s) are available. Use only the guardian's notes below; do not infer facts about people from file names.` : "No image assets have been uploaded yet.";
    // Story suggestions use the larger model, so they cost the same as a high-quality final polish.
    const suggestion = await runMeteredAi(ctx.user.id, "final polish", { model: "gpt-5-mini", maxCompletionTokens: 700, requestUnits: 3 }, async () => {
        const response = await invokeLLM({
          model: "gpt-5-mini",
          maxTokens: 700,
          messages: [
            { role: "system", content: "You write original, gentle, age-appropriate children's book ideas. Never identify people from images, make medical or sensitive claims, or mention private storage. Respect supplied names and notes. Return only the requested JSON." },
            { role: "user", content: `Create a warm story suggestion for a personalised ${book.bookType}. Theme: ${input.theme}. Main character name: ${input.characterName || book.characterName || "the child"}. Guardian's image notes: ${input.photoNotes || "No notes supplied; keep scenes imaginative and general."}. Existing opening: ${input.storyStart || "None"}. Asset context: ${assetSummary}. Produce an engaging 150-220 word story with 3-4 page moments.` },
          ],
          responseFormat: { type: "json_schema", json_schema: { name: "story_suggestion", strict: true, schema: { type: "object", properties: { title: { type: "string" }, story: { type: "string" }, pageMoments: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 4 } }, required: ["title", "story", "pageMoments"], additionalProperties: false } } },
        });
        const content = response.choices[0]?.message.content;
        if (typeof content !== "string") throw new Error("Story suggestion was empty.");
        return { result: parseStorySuggestion(content), usage: response.usage };
    }).catch(rethrowAsFriendly("We couldn't write a story suggestion just now. Please try again in a moment."));
    const db = await getDb();
    if (!db) throw new Error("Database connection is unavailable.");
    const [result] = await db.insert(storyAlternatives).values({
      bookId: book.id,
      ownerId: ctx.user.id,
      theme: input.theme,
      title: suggestion.title,
      story: suggestion.story,
      pageMoments: JSON.stringify(suggestion.pageMoments),
    });
    return { id: Number(result.insertId), ...suggestion };
  }),

  listStoryAlternatives: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND", message: "This memory book was not found." });
    const alternatives = await getStoryAlternativesForOwner(book.id, ctx.user.id);
    return alternatives.map(hydrateStoryAlternative);
  }),

  applyStoryAlternative: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), alternativeId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND", message: "This memory book was not found." });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection is unavailable." });
    const rows = await db.select().from(storyAlternatives).where(and(eq(storyAlternatives.id, input.alternativeId), eq(storyAlternatives.bookId, book.id), eq(storyAlternatives.ownerId, ctx.user.id))).limit(1);
    const alternative = rows[0];
    if (!alternative) throw new TRPCError({ code: "NOT_FOUND", message: "This story alternative was not found." });
    const hydrated = hydrateStoryAlternative(alternative);
    return { title: hydrated.title, story: hydrated.story, pageMoments: hydrated.pageMoments };
  }),

  update: protectedProcedure.input(safeBookInput.extend({ bookId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection is unavailable." });
    const { bookId, ...values } = input;
    const book = await getBookForOwner(bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND", message: "This memory book was not found." });
    if (isWithPrintDesk(book.status)) throw new TRPCError({ code: "CONFLICT", message: PRINT_DESK_LOCKED_MESSAGE });
    await db.update(books).set(values).where(and(eq(books.id, bookId), eq(books.ownerId, ctx.user.id)));
    return { success: true };
  }),

  addPage: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), layout: z.enum(["full image", "two-up", "story spread", "dedication", "collage", "comic", "freeform"]), content: z.string().trim().max(4000).default("") })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const access = await getBookAccess(input.bookId, ctx.user);
    if (!access) throw new TRPCError({ code: "NOT_FOUND" });
    if (!canEditBook(access.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Viewer collaborators cannot edit pages." });
    const book = access.book;
    if (isWithPrintDesk(book.status)) throw new TRPCError({ code: "CONFLICT", message: PRINT_DESK_LOCKED_MESSAGE });
    const pageCount = await getBookPageCount(input.bookId);
    if (pageCount >= MAX_PAGES_PER_BOOK) throw new TRPCError({ code: "BAD_REQUEST", message: `A book can have up to ${MAX_PAGES_PER_BOOK} pages.` });
    const [result] = await db.insert(bookPages).values({ bookId: input.bookId, pageNumber: pageCount + 1, layout: input.layout, content: input.content });
    const pageId = Number(result.insertId);
    await db.insert(pageRevisionHistory).values({ bookId: book.id, pageId, actorUserId: ctx.user.id, actorName: ctx.user.name ?? "Book collaborator", action: "created", layout: input.layout, contentSnapshot: input.content });
    return { pageNumber: pageCount + 1, pageId };
  }),

  updatePage: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), pageId: z.number().int().positive(), layout: z.enum(["full image", "two-up", "story spread", "dedication", "collage", "comic", "freeform"]), content: z.string().trim().max(4000) })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const access = await getBookAccess(input.bookId, ctx.user);
    if (!access) throw new TRPCError({ code: "NOT_FOUND" });
    if (!canEditBook(access.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Viewer collaborators cannot edit pages." });
    const book = access.book;
    if (isWithPrintDesk(book.status)) throw new TRPCError({ code: "CONFLICT", message: PRINT_DESK_LOCKED_MESSAGE });
    const rows = await db.select({ id: bookPages.id }).from(bookPages).where(and(eq(bookPages.id, input.pageId), eq(bookPages.bookId, book.id))).limit(1);
    if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "This page was not found." });
    await db.transaction(async tx => {
      await tx.update(bookPages).set({ layout: input.layout, content: input.content }).where(eq(bookPages.id, input.pageId));
      await tx.insert(pageRevisionHistory).values({ bookId: book.id, pageId: input.pageId, actorUserId: ctx.user.id, actorName: ctx.user.name ?? "Book collaborator", action: "updated", layout: input.layout, contentSnapshot: input.content });
    });
    return { success: true };
  }),

  submitOrder: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    if (isWithPrintDesk(book.status)) return { success: true, alreadySubmitted: true };
    // Occasion books are written for you; albums and storybooks need at least one saved page.
    if ((book.bookType === "photo album" || book.bookType === "children's storybook") && (await getBookPageCount(book.id)) === 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Save at least one page before sending this book to the print desk." });
    }
    await db.transaction(async tx => {
      await tx.update(books).set({ status: "submitted" }).where(eq(books.id, book.id));
      const [result] = await tx.insert(orders).values({ bookId: book.id, ownerId: ctx.user.id, customerName: ctx.user.name ?? "Memorybook customer", customerEmail: ctx.user.email ?? null, status: "submitted" });
      await tx.insert(notifications).values({ orderId: Number(result.insertId), notificationType: "new order", message: `New ${book.bookType} order: ${book.title}.` });
    });
    return { success: true, alreadySubmitted: false };
  }),
});

export const assetRouter = router({
  upload: protectedProcedure.use(rateLimit("upload", 40, 60_000)).input(z.object({
    bookId: z.number().int().positive(),
    fileName: z.string().trim().min(1).max(160),
    mimeType: z.string().regex(/^image\/(jpeg|png|webp)$/),
    assetKind: z.enum(ASSET_KINDS),
    dataUrl: z.string().startsWith("data:image/").max(8_000_000),
  })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND", message: "Only the book owner can upload assets." });
    if (isWithPrintDesk(book.status)) throw new TRPCError({ code: "CONFLICT", message: PRINT_DESK_LOCKED_MESSAGE });
    const [header, base64] = input.dataUrl.split(",", 2);
    if (header !== `data:${input.mimeType};base64`) throw new TRPCError({ code: "BAD_REQUEST", message: "Upload JPEG, PNG or WebP images only." });
    if (!base64) throw new TRPCError({ code: "BAD_REQUEST", message: "The image could not be read." });
    const bytes = Buffer.from(base64, "base64");
    if (bytes.byteLength > 5 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "Images must be smaller than 5 MB." });
    if (!matchesImageSignature(bytes, input.mimeType)) throw new TRPCError({ code: "BAD_REQUEST", message: "That file isn't a JPEG, PNG or WebP image." });
    const [{ assetCount }] = await db.select({ assetCount: count() }).from(bookAssets).where(eq(bookAssets.bookId, book.id));
    if (assetCount >= MAX_ASSETS_PER_BOOK) throw new TRPCError({ code: "BAD_REQUEST", message: `A book can hold up to ${MAX_ASSETS_PER_BOOK} images.` });
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "-");
    const fileKey = `private-books/${ctx.user.id}/${book.id}/${Date.now()}-${safeName}`;
    // Read the pixel size from the plain bytes now: once encrypted, the header is unreadable.
    const dimensions = readImageDimensions(bytes, input.mimeType);
    const saved = await storagePut(fileKey, encryptPrivateAsset(bytes), "application/octet-stream");
    const [result] = await db.insert(bookAssets).values({ bookId: book.id, ownerId: ctx.user.id, storageKey: saved.key, fileName: input.fileName, mimeType: input.mimeType, assetKind: input.assetKind, width: dimensions?.width ?? null, height: dimensions?.height ?? null });
    return { success: true, fileName: input.fileName, assetId: Number(result.insertId), width: dimensions?.width ?? null, height: dimensions?.height ?? null };
  }),
});
