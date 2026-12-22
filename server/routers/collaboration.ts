import { TRPCError } from "@trpc/server";
import { and, count, desc, eq, gt } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { bookCollaborators, bookPages, books, collaborationNotifications, collaborationPresence, collaboratorPageComments, pageRevisionHistory, printReadinessChecklists, printVendorHandoffs, proofApprovals, proofNoteTemplates, proofVersionNotes, proofVersionSnapshots, reusablePageTemplates, reviewAssignments, reviewComments, sharedPreviewLinks, users } from "../../drizzle/schema";
import { canEditBook, getBookAccess, getBookForOwner, getBookPages } from "../books";
import { getDb } from "../db";
import { adminProcedure, publicProcedure, protectedProcedure, rateLimit, router } from "../_core/trpc";
import { PRINT_DESK_LOCKED_MESSAGE, isWithPrintDesk } from "../bookTypes";

/** Family review links are public, so comments per link are capped. */
export const MAX_COMMENTS_PER_REVIEW_LINK = 200;

const pageLayoutSchema = z.enum(["full image", "two-up", "story spread", "dedication", "collage", "comic", "freeform"]);
const blockSchema = z.object({ id: z.string().min(1).max(140), kind: z.enum(["image", "text"]), label: z.string().max(160), content: z.string().max(4000) });
const proofTemplateCategorySchema = z.enum(["approval", "cover and layout", "copy and typography", "final review"]);
export const reviewCommentInputSchema = z.object({ token: z.string().min(20).max(100), page: z.number().int().min(1).max(100), reviewerName: z.string().trim().max(80).optional(), comment: z.string().trim().min(1).max(500) });
export const ownerReplyInputSchema = z.object({ commentId: z.number().int().positive(), reply: z.string().trim().min(1).max(500) });
export const collaboratorInviteSchema = z.object({ bookId: z.number().int().positive(), email: z.string().trim().email().max(320), role: z.enum(["editor", "viewer"]) });
export const hashReviewToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function isReviewLinkAvailable(link: { expiresAt: Date; revokedAt: Date | null }, now = Date.now()) {
  return !link.revokedAt && link.expiresAt.getTime() > now;
}

export function hydrateReusableTemplate(template: { id: number; name: string; layout: string; blocks: string }) {
  return { id: template.id, name: template.name, layout: pageLayoutSchema.parse(template.layout), blocks: z.array(blockSchema).min(1).max(30).parse(JSON.parse(template.blocks)) };
}

export function buildReviewCommentRecord(sharedPreviewLinkId: number, input: z.infer<typeof reviewCommentInputSchema>) {
  return { sharedPreviewLinkId, pageNumber: input.page, reviewerName: input.reviewerName?.trim() || null, comment: input.comment.trim() };
}

export function normalizeCollaboratorEmail(email: string) {
  return email.trim().toLowerCase();
}

export function canAcceptCollaboration(input: { status: "invited" | "active" | "removed"; email: string; userEmail: string | null }) {
  return input.status === "invited" && Boolean(input.userEmail) && input.email === normalizeCollaboratorEmail(input.userEmail!);
}

export function isPresenceFresh(lastSeenAt: Date, now = Date.now()) {
  return lastSeenAt.getTime() > now - 45_000;
}

export function buildCollaborationNotification(input: { recipientEmail: string; bookId: number; notificationType: "invitation" | "access changed" | "access removed" | "invitation accepted" | "print milestone"; message: string }) {
  return { ...input, recipientEmail: normalizeCollaboratorEmail(input.recipientEmail), message: input.message.trim() };
}

export function buildPresenceRecord(input: { pageId: number | null; displayName: string; cursorX?: number | null; cursorY?: number | null }) {
  const coordinate = (value: number | null | undefined) => value === null || value === undefined ? null : Math.min(1000, Math.max(0, Math.round(value)));
  return { pageId: input.pageId, displayName: input.displayName.trim() || "Book collaborator", cursorX: coordinate(input.cursorX), cursorY: coordinate(input.cursorY), lastSeenAt: new Date() };
}

export function buildRollbackRevision(input: { bookId: number; pageId: number; actorUserId: number; actorName: string; layout: "full image" | "two-up" | "story spread" | "dedication" | "collage" | "comic" | "freeform"; contentSnapshot: string }) {
  return { ...input, actorName: input.actorName.trim() || "Book owner", action: "reverted" as const };
}

export function buildBookActivity(revisions: Array<{ id: number; pageId: number; actorName: string; action: string; layout: string; createdAt: Date }>, comments: Array<{ id: number; pageNumber: number; reviewerName: string | null; createdAt: Date }> = []) {
  const events: Array<{ id: string; type: "edit" | "comment"; pageId: number; actor: string; message: string; createdAt: Date }> = revisions.map(revision => ({ id: `revision-${revision.id}`, type: "edit", pageId: revision.pageId, actor: revision.actorName, message: `${revision.actorName} ${revision.action} a ${revision.layout} layout`, createdAt: revision.createdAt }));
  comments.forEach(comment => { const actor = comment.reviewerName || "A family reviewer"; events.push({ id: `comment-${comment.id}`, type: "comment", pageId: comment.pageNumber, actor, message: `${actor} left feedback`, createdAt: comment.createdAt }); });
  return events.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 40);
}

export function canConfirmPrintReadiness(input: { pagesReviewed: boolean; commentsResolved: boolean; finalChecked: boolean }) {
  return !input.finalChecked || (input.pagesReviewed && input.commentsResolved);
}

export function canCreateReviewAssignment(input: { isOwner: boolean; collaboratorStatus: "invited" | "active" | "removed"; pageBelongsToBook: boolean }) {
  return input.isOwner && input.collaboratorStatus === "active" && input.pageBelongsToBook;
}

export function canCompleteReviewAssignment(input: { assignmentEmail: string; userEmail: string; collaboratorStatus: "invited" | "active" | "removed" }) {
  return input.collaboratorStatus === "active" && normalizeCollaboratorEmail(input.assignmentEmail) === normalizeCollaboratorEmail(input.userEmail);
}

export function recommendProofNoteCategory(recentEdits: string[], bookType: string) {
  const activity = recentEdits.join(" ").toLowerCase();
  if (/(cover|layout|collage|comic|freeform|image)/.test(activity)) return "cover and layout" as const;
  if (/(text|story|copy|typography|wording)/.test(activity)) return "copy and typography" as const;
  if (/(newborn|birthday|bedtime|new sibling|big bro\/sis)/.test(bookType.toLowerCase()) && activity.includes("updated")) return "final review" as const;
  return "approval" as const;
}

export function buildOwnerProofNoteTemplate(ownerId: number, input: { name: string; category: "approval" | "cover and layout" | "copy and typography" | "final review"; applicableBookType: string; content: string }) {
  return { ownerId, ...input, name: input.name.trim(), applicableBookType: input.applicableBookType.trim(), content: input.content.trim() };
}

function pdfEscape(value: string) { return value.normalize("NFKD").replace(/[^\x20-\x7E]/g, "'").replace(/([\\()])/g, "\\$1"); }

function pageProofCommands(title: string, page: { pageNumber: number; layout: string; content?: string }) {
  let blocks: Array<{ kind?: string; label?: string; content?: string }> = [];
  try { const parsed = JSON.parse(page.content ?? "{}"); blocks = Array.isArray(parsed.blocks) ? parsed.blocks : []; } catch { blocks = []; }
  const visualBlocks = blocks.slice(0, 6).map((block, index) => {
    const x = 78 + (index % 2) * 230;
    const y = 395 - Math.floor(index / 2) * 100;
    const fill = block.kind === "image" ? "0.88 0.79 0.70" : "0.82 0.89 0.80";
    const label = block.kind === "image" ? `IMAGE PLACEHOLDER · ${block.label ?? "private image"}` : (block.content ?? block.label ?? "text block").slice(0, 58);
    return `q ${fill} rg ${x} ${y} 195 76 re f Q 0.72 0.62 0.52 RG ${x} ${y} 195 76 re S BT /F1 9 Tf ${x + 10} ${y + 34} Td (${pdfEscape(label)}) Tj ET`;
  }).join("\n");
  const fallback = blocks.length ? "" : `q 0.92 0.88 0.82 rg 78 315 456 156 re f Q 0.75 0.66 0.57 RG 78 315 456 156 re S BT /F1 12 Tf 96 390 Td (SAVED ${pdfEscape(page.layout.toUpperCase())} LAYOUT) Tj ET`;
  return `q 0.99 0.97 0.94 rg 0 0 612 792 re f Q BT /F1 9 Tf 54 748 Td (MEMORYBOOK OWNER PROOF - WATERMARKED - NOT FOR PRINT) Tj ET BT /F1 18 Tf 54 714 Td (${pdfEscape(title)}) Tj ET BT /F1 11 Tf 54 690 Td (PAGE ${page.pageNumber} - ${pdfEscape(page.layout.toUpperCase())} LAYOUT) Tj ET 0.95 0.92 0.88 RG 54 110 504 540 re S ${visualBlocks} ${fallback} 0.85 0.85 0.85 rg BT /F1 28 Tf 128 365 Td (OWNER PROOF - NOT FOR PRINT) Tj ET`;
}

export function createWatermarkedProofPdf(input: { title: string; pages: Array<{ pageNumber: number; layout: string; content?: string }> }) {
  const proofPages = input.pages.length ? input.pages : [{ pageNumber: 1, layout: "empty", content: "" }];
  const pageObjectIds = proofPages.map((_, index) => 4 + index * 2);
  const objects: string[] = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${pageObjectIds.map(id => `${id} 0 R`).join(" ")}] /Count ${proofPages.length} >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  proofPages.forEach((page, index) => {
    const pageObjectId = 4 + index * 2;
    const contentObjectId = pageObjectId + 1;
    const commands = pageProofCommands(input.title, page);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjectId} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(commands)} >>\nstream\n${commands}\nendstream`);
  });
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return `data:application/pdf;base64,${Buffer.from(pdf).toString("base64")}`;
}

export function buildPrintHandoffSteps(status: "proof approved" | "sent to vendor" | "in production" | "quality check" | "shipped" | "delivered") {
  const steps = ["proof approved", "sent to vendor", "in production", "quality check", "shipped", "delivered"] as const;
  const current = steps.indexOf(status);
  return steps.map((step, index) => ({ key: step, complete: index <= current, current: index === current }));
}

export function parseProofSnapshot(pageSnapshots: string) {
  return z.array(z.object({ pageNumber: z.number().int().positive(), layout: z.string(), content: z.string() })).parse(JSON.parse(pageSnapshots));
}

const FRAME_COLOURS: Record<string, { cloth: string; ink: string }> = {
  ivory: { cloth: "#E4D2B2", ink: "#4E3A28" },
  navy: { cloth: "#2C415B", ink: "#F1E4C8" },
  forest: { cloth: "#3F6150", ink: "#F0E5CA" },
  burgundy: { cloth: "#6E3341", ink: "#F3E1CB" },
  charcoal: { cloth: "#3D403F", ink: "#ECE2CF" },
};

function protectedFrame(title: string, dedication: string | null, page: number, pageCount: number, coverColor?: string | null) {
  const { cloth, ink } = FRAME_COLOURS[coverColor ?? ""] ?? FRAME_COLOURS.forest;
  const safeTitle = (page === 1 ? title : dedication || "With love, always.").replace(/[&<>'"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&apos;", '"': "&quot;" }[character] ?? character));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="#fffaf1"/><rect x="50" y="35" width="700" height="530" rx="26" fill="${cloth}"/><rect x="76" y="61" width="648" height="478" rx="17" fill="none" stroke="${ink}" stroke-opacity=".42"/><text x="400" y="150" text-anchor="middle" fill="${ink}" fill-opacity=".78" font-family="Arial, sans-serif" font-size="17">Family review copy</text><text x="400" y="305" text-anchor="middle" fill="${ink}" font-family="Georgia, serif" font-size="48">${safeTitle}</text><text x="400" y="360" text-anchor="middle" fill="${ink}" fill-opacity=".78" font-family="Arial, sans-serif" font-size="16">Page ${page} of ${pageCount}</text><g transform="rotate(-24 400 300)"><text x="400" y="300" text-anchor="middle" fill="${ink}" fill-opacity=".34" font-family="Arial, sans-serif" font-size="34" font-weight="700" letter-spacing="7">MEMORYBOOK REVIEW</text></g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const collaborationRouter = router({
  listPages: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const access = await getBookAccess(input.bookId, ctx.user);
    if (!access) throw new TRPCError({ code: "NOT_FOUND" });
    const pages = await getBookPages(access.book.id);
    return pages.map(page => ({ id: page.id, pageNumber: page.pageNumber, layout: page.layout, content: page.content }));
  }),

  listCollaboratorComments: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), pageId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const access = await getBookAccess(input.bookId, ctx.user);
    if (!access) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return [];
    return db.select().from(collaboratorPageComments).where(and(eq(collaboratorPageComments.bookId, access.book.id), eq(collaboratorPageComments.pageId, input.pageId))).orderBy(desc(collaboratorPageComments.createdAt));
  }),

  addCollaboratorComment: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), pageId: z.number().int().positive(), comment: z.string().trim().min(1).max(500) })).mutation(async ({ ctx, input }) => {
    const access = await getBookAccess(input.bookId, ctx.user);
    if (!access) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const page = await db.select({ id: bookPages.id }).from(bookPages).where(and(eq(bookPages.id, input.pageId), eq(bookPages.bookId, access.book.id))).limit(1);
    if (!page[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "This page does not belong to the shared book." });
    const [result] = await db.insert(collaboratorPageComments).values({ bookId: access.book.id, pageId: input.pageId, authorUserId: ctx.user.id, authorName: ctx.user.name ?? "Book collaborator", comment: input.comment.trim() });
    return { id: Number(result.insertId) };
  }),

  reorderPages: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), orderedPageIds: z.array(z.number().int().positive()).min(1).max(80) })).mutation(async ({ ctx, input }) => {
    const access = await getBookAccess(input.bookId, ctx.user);
    if (!access) throw new TRPCError({ code: "NOT_FOUND" });
    if (!canEditBook(access.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Viewer collaborators cannot reorder pages." });
    const book = access.book;
    if (isWithPrintDesk(book.status)) throw new TRPCError({ code: "CONFLICT", message: PRINT_DESK_LOCKED_MESSAGE });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const pages = await getBookPages(book.id);
    const actualIds = pages.map(page => page.id).sort((a, b) => a - b);
    const suppliedIds = [...input.orderedPageIds].sort((a, b) => a - b);
    if (actualIds.length !== suppliedIds.length || actualIds.some((id, index) => id !== suppliedIds[index])) throw new TRPCError({ code: "BAD_REQUEST", message: "The supplied pages do not match this book." });
    await db.transaction(async tx => {
      for (let index = 0; index < input.orderedPageIds.length; index++) {
        const pageId = input.orderedPageIds[index]!;
        await tx.update(bookPages).set({ pageNumber: 1000 + index }).where(and(eq(bookPages.id, pageId), eq(bookPages.bookId, book.id)));
      }
      for (let index = 0; index < input.orderedPageIds.length; index++) {
        const pageId = input.orderedPageIds[index]!;
        await tx.update(bookPages).set({ pageNumber: index + 1 }).where(and(eq(bookPages.id, pageId), eq(bookPages.bookId, book.id)));
      }
    });
    return { success: true };
  }),

  listTemplates: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return [];
    const templates = await db.select().from(reusablePageTemplates).where(eq(reusablePageTemplates.ownerId, ctx.user.id));
    return templates.map(hydrateReusableTemplate);
  }),

  saveTemplate: protectedProcedure.input(z.object({ name: z.string().trim().min(1).max(80), layout: pageLayoutSchema, blocks: z.array(blockSchema).min(1).max(30) })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const [result] = await db.insert(reusablePageTemplates).values({ ownerId: ctx.user.id, name: input.name, layout: input.layout, blocks: JSON.stringify(input.blocks) });
    return { id: Number(result.insertId) };
  }),

  createReviewLink: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), expiresInHours: z.union([z.literal(24), z.literal(72), z.literal(168)]).default(72) })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const token = randomBytes(24).toString("base64url");
    const expiresAt = new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000);
    const [result] = await db.insert(sharedPreviewLinks).values({ bookId: book.id, ownerId: ctx.user.id, tokenHash: hashReviewToken(token), expiresAt });
    return { id: Number(result.insertId), token, expiresAt };
  }),

  listReviewLinks: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return [];
    return db.select({ id: sharedPreviewLinks.id, expiresAt: sharedPreviewLinks.expiresAt, revokedAt: sharedPreviewLinks.revokedAt, createdAt: sharedPreviewLinks.createdAt }).from(sharedPreviewLinks).where(and(eq(sharedPreviewLinks.bookId, book.id), eq(sharedPreviewLinks.ownerId, ctx.user.id)));
  }),

  revokeReviewLink: protectedProcedure.input(z.object({ linkId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    await db.update(sharedPreviewLinks).set({ revokedAt: new Date() }).where(and(eq(sharedPreviewLinks.id, input.linkId), eq(sharedPreviewLinks.ownerId, ctx.user.id)));
    return { success: true };
  }),

  getSharedPreview: publicProcedure.input(z.object({ token: z.string().min(20).max(100), page: z.number().int().min(1).default(1) })).query(async ({ input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const links = await db.select().from(sharedPreviewLinks).where(eq(sharedPreviewLinks.tokenHash, hashReviewToken(input.token))).limit(1);
    const link = links[0];
    if (!link || !isReviewLinkAvailable(link)) throw new TRPCError({ code: "NOT_FOUND", message: "This family review link has expired or is unavailable." });
    const bookRows = await db.select().from(books).where(eq(books.id, link.bookId)).limit(1);
    const book = bookRows[0];
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const pageCount = (await getBookPages(book.id)).length + 2;
    const currentPage = Math.min(input.page, Math.max(1, pageCount));
    return { title: book.title, page: currentPage, pageCount, expiresAt: link.expiresAt, frameDataUri: protectedFrame(book.title, book.dedication, currentPage, pageCount, book.coverColor), protection: { rawAssetsIncluded: false, serverWatermark: true } };
  }),

  listReviewComments: publicProcedure.input(z.object({ token: z.string().min(20).max(100), page: z.number().int().min(1).max(100) })).query(async ({ input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const links = await db.select().from(sharedPreviewLinks).where(eq(sharedPreviewLinks.tokenHash, hashReviewToken(input.token))).limit(1);
    const link = links[0];
    if (!link || !isReviewLinkAvailable(link)) throw new TRPCError({ code: "NOT_FOUND", message: "This family review link has expired or is unavailable." });
    return db.select({ id: reviewComments.id, reviewerName: reviewComments.reviewerName, comment: reviewComments.comment, ownerReply: reviewComments.ownerReply, ownerRepliedAt: reviewComments.ownerRepliedAt, resolvedAt: reviewComments.resolvedAt, createdAt: reviewComments.createdAt }).from(reviewComments).where(and(eq(reviewComments.sharedPreviewLinkId, link.id), eq(reviewComments.pageNumber, input.page)));
  }),

  addReviewComment: publicProcedure.use(rateLimit("review-comment", 20, 10 * 60_000)).input(reviewCommentInputSchema).mutation(async ({ input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const links = await db.select().from(sharedPreviewLinks).where(eq(sharedPreviewLinks.tokenHash, hashReviewToken(input.token))).limit(1);
    const link = links[0];
    if (!link || !isReviewLinkAvailable(link)) throw new TRPCError({ code: "NOT_FOUND", message: "This family review link has expired or is unavailable." });
    const pageCount = (await getBookPages(link.bookId)).length + 2;
    if (input.page > pageCount) throw new TRPCError({ code: "BAD_REQUEST", message: "This page is outside the shared preview." });
    const [{ commentCount }] = await db.select({ commentCount: count() }).from(reviewComments).where(eq(reviewComments.sharedPreviewLinkId, link.id));
    if (commentCount >= MAX_COMMENTS_PER_REVIEW_LINK) throw new TRPCError({ code: "BAD_REQUEST", message: "This review link has reached its comment limit. Ask the book owner for a new link." });
    const [result] = await db.insert(reviewComments).values(buildReviewCommentRecord(link.id, input));
    return { id: Number(result.insertId) };
  }),

  listOwnerReviewComments: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return [];
    return db.select({ id: reviewComments.id, pageNumber: reviewComments.pageNumber, reviewerName: reviewComments.reviewerName, comment: reviewComments.comment, ownerReply: reviewComments.ownerReply, ownerRepliedAt: reviewComments.ownerRepliedAt, resolvedAt: reviewComments.resolvedAt, ownerReadAt: reviewComments.ownerReadAt, createdAt: reviewComments.createdAt }).from(reviewComments).innerJoin(sharedPreviewLinks, eq(reviewComments.sharedPreviewLinkId, sharedPreviewLinks.id)).where(and(eq(sharedPreviewLinks.bookId, book.id), eq(sharedPreviewLinks.ownerId, ctx.user.id)));
  }),

  replyToReviewComment: protectedProcedure.input(ownerReplyInputSchema).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const rows = await db.select({ id: reviewComments.id }).from(reviewComments).innerJoin(sharedPreviewLinks, eq(reviewComments.sharedPreviewLinkId, sharedPreviewLinks.id)).where(and(eq(reviewComments.id, input.commentId), eq(sharedPreviewLinks.ownerId, ctx.user.id))).limit(1);
    if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND" });
    await db.update(reviewComments).set({ ownerReply: input.reply, ownerRepliedAt: new Date(), ownerReadAt: new Date() }).where(eq(reviewComments.id, input.commentId));
    return { success: true };
  }),

  resolveReviewComment: protectedProcedure.input(z.object({ commentId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const rows = await db.select({ id: reviewComments.id }).from(reviewComments).innerJoin(sharedPreviewLinks, eq(reviewComments.sharedPreviewLinkId, sharedPreviewLinks.id)).where(and(eq(reviewComments.id, input.commentId), eq(sharedPreviewLinks.ownerId, ctx.user.id))).limit(1);
    if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND" });
    await db.update(reviewComments).set({ resolvedAt: new Date(), ownerReadAt: new Date() }).where(eq(reviewComments.id, input.commentId));
    return { success: true };
  }),

  markOwnerCommentsRead: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const comments = await db.select({ id: reviewComments.id }).from(reviewComments).innerJoin(sharedPreviewLinks, eq(reviewComments.sharedPreviewLinkId, sharedPreviewLinks.id)).where(and(eq(sharedPreviewLinks.bookId, book.id), eq(sharedPreviewLinks.ownerId, ctx.user.id)));
    for (const comment of comments) await db.update(reviewComments).set({ ownerReadAt: new Date() }).where(eq(reviewComments.id, comment.id));
    return { success: true };
  }),

  listCollaborators: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return [];
    return db.select().from(bookCollaborators).where(and(eq(bookCollaborators.bookId, book.id), eq(bookCollaborators.ownerId, ctx.user.id)));
  }),

  inviteCollaborator: protectedProcedure.input(collaboratorInviteSchema).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const email = normalizeCollaboratorEmail(input.email);
    if (ctx.user.email && email === normalizeCollaboratorEmail(ctx.user.email)) throw new TRPCError({ code: "BAD_REQUEST", message: "Book owners already have full access." });
    const existing = await db.select().from(bookCollaborators).where(and(eq(bookCollaborators.bookId, book.id), eq(bookCollaborators.email, email))).limit(1);
    if (existing[0] && existing[0].status !== "removed") throw new TRPCError({ code: "CONFLICT", message: "This collaborator is already invited." });
    if (existing[0]) {
      await db.update(bookCollaborators).set({ role: input.role, status: "invited", acceptedByUserId: null, acceptedAt: null, removedAt: null }).where(eq(bookCollaborators.id, existing[0].id));
      await db.insert(collaborationNotifications).values({ recipientEmail: email, bookId: book.id, notificationType: "invitation", message: `You have been invited to collaborate on “${book.title}” as an ${input.role}.` });
      return { id: existing[0].id, status: "invited" as const };
    }
    const [result] = await db.insert(bookCollaborators).values({ bookId: book.id, ownerId: ctx.user.id, email, role: input.role, status: "invited" });
    await db.insert(collaborationNotifications).values({ recipientEmail: email, bookId: book.id, notificationType: "invitation", message: `You have been invited to collaborate on “${book.title}” as an ${input.role}.` });
    return { id: Number(result.insertId), status: "invited" as const };
  }),

  removeCollaborator: protectedProcedure.input(z.object({ collaboratorId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const target = await db.select().from(bookCollaborators).where(and(eq(bookCollaborators.id, input.collaboratorId), eq(bookCollaborators.ownerId, ctx.user.id))).limit(1);
    if (!target[0]) throw new TRPCError({ code: "NOT_FOUND" });
    await db.update(bookCollaborators).set({ status: "removed", removedAt: new Date() }).where(eq(bookCollaborators.id, target[0].id));
    await db.insert(collaborationNotifications).values({ recipientEmail: target[0].email, bookId: target[0].bookId, notificationType: "access removed", message: "Your access to a shared memory book has been removed." });
    return { success: true };
  }),

  updateCollaboratorRole: protectedProcedure.input(z.object({ collaboratorId: z.number().int().positive(), role: z.enum(["editor", "viewer"]) })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const target = await db.select().from(bookCollaborators).where(and(eq(bookCollaborators.id, input.collaboratorId), eq(bookCollaborators.ownerId, ctx.user.id))).limit(1);
    if (!target[0]) throw new TRPCError({ code: "NOT_FOUND" });
    await db.update(bookCollaborators).set({ role: input.role }).where(eq(bookCollaborators.id, target[0].id));
    await db.insert(collaborationNotifications).values({ recipientEmail: target[0].email, bookId: target[0].bookId, notificationType: "access changed", message: `Your collaboration role has changed to ${input.role}.` });
    return { success: true };
  }),

  myCollaborations: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db || !ctx.user.email) return [];
    return db.select({ collaboratorId: bookCollaborators.id, bookId: books.id, title: books.title, bookType: books.bookType, role: bookCollaborators.role, status: bookCollaborators.status }).from(bookCollaborators).innerJoin(books, eq(bookCollaborators.bookId, books.id)).where(and(eq(bookCollaborators.email, normalizeCollaboratorEmail(ctx.user.email)), eq(bookCollaborators.status, "active")));
  }),

  myInvitations: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db || !ctx.user.email) return [];
    return db.select({ collaboratorId: bookCollaborators.id, bookId: books.id, title: books.title, bookType: books.bookType, role: bookCollaborators.role, status: bookCollaborators.status }).from(bookCollaborators).innerJoin(books, eq(bookCollaborators.bookId, books.id)).where(and(eq(bookCollaborators.email, normalizeCollaboratorEmail(ctx.user.email)), eq(bookCollaborators.status, "invited")));
  }),

  sharedBookDetails: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const access = await getBookAccess(input.bookId, ctx.user);
    if (!access) throw new TRPCError({ code: "NOT_FOUND" });
    return { id: access.book.id, title: access.book.title, bookType: access.book.bookType, role: access.role };
  }),

  acceptMyInvitation: protectedProcedure.input(z.object({ collaboratorId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    if (!ctx.user.email) throw new TRPCError({ code: "BAD_REQUEST", message: "An email address is required to accept collaboration." });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const rows = await db.select().from(bookCollaborators).where(and(eq(bookCollaborators.id, input.collaboratorId), eq(bookCollaborators.email, normalizeCollaboratorEmail(ctx.user.email)), eq(bookCollaborators.status, "invited"))).limit(1);
    if (!rows[0] || !canAcceptCollaboration({ status: rows[0].status, email: rows[0].email, userEmail: ctx.user.email })) throw new TRPCError({ code: "NOT_FOUND", message: "This invitation is unavailable." });
    await db.update(bookCollaborators).set({ status: "active", acceptedByUserId: ctx.user.id, acceptedAt: new Date() }).where(eq(bookCollaborators.id, input.collaboratorId));
    return { success: true };
  }),

  heartbeatPresence: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), pageId: z.number().int().positive().nullable(), cursorX: z.number().int().min(0).max(1000).nullable().optional(), cursorY: z.number().int().min(0).max(1000).nullable().optional() })).mutation(async ({ ctx, input }) => {
    const access = await getBookAccess(input.bookId, ctx.user);
    if (!access) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    if (input.pageId) {
      const page = await db.select({ id: bookPages.id }).from(bookPages).where(and(eq(bookPages.id, input.pageId), eq(bookPages.bookId, input.bookId))).limit(1);
      if (!page[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "This page does not belong to the shared book." });
    }
    const existing = await db.select().from(collaborationPresence).where(and(eq(collaborationPresence.bookId, input.bookId), eq(collaborationPresence.userId, ctx.user.id))).limit(1);
    const values = buildPresenceRecord({ pageId: input.pageId, displayName: ctx.user.name ?? "Book collaborator", cursorX: input.cursorX, cursorY: input.cursorY });
    if (existing[0]) await db.update(collaborationPresence).set(values).where(eq(collaborationPresence.id, existing[0].id));
    else await db.insert(collaborationPresence).values({ bookId: input.bookId, userId: ctx.user.id, ...values });
    return { success: true };
  }),

  listPresence: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), pageId: z.number().int().positive().nullable() })).query(async ({ ctx, input }) => {
    const access = await getBookAccess(input.bookId, ctx.user);
    if (!access) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return [];
    const cutoff = new Date(Date.now() - 45_000);
    const scope = input.pageId ? and(eq(collaborationPresence.bookId, input.bookId), eq(collaborationPresence.pageId, input.pageId), gt(collaborationPresence.lastSeenAt, cutoff)) : and(eq(collaborationPresence.bookId, input.bookId), gt(collaborationPresence.lastSeenAt, cutoff));
    return db.select({ userId: collaborationPresence.userId, displayName: collaborationPresence.displayName, pageId: collaborationPresence.pageId, cursorX: collaborationPresence.cursorX, cursorY: collaborationPresence.cursorY, lastSeenAt: collaborationPresence.lastSeenAt }).from(collaborationPresence).where(scope);
  }),

  listBookActivity: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const access = await getBookAccess(input.bookId, ctx.user);
    if (!access) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return [];
    const revisions = await db.select({ id: pageRevisionHistory.id, pageId: pageRevisionHistory.pageId, actorName: pageRevisionHistory.actorName, action: pageRevisionHistory.action, layout: pageRevisionHistory.layout, createdAt: pageRevisionHistory.createdAt }).from(pageRevisionHistory).where(eq(pageRevisionHistory.bookId, access.book.id)).orderBy(desc(pageRevisionHistory.createdAt)).limit(30);
    let comments: Array<{ id: number; pageNumber: number; reviewerName: string | null; createdAt: Date }> = await db.select({ id: collaboratorPageComments.id, pageNumber: collaboratorPageComments.pageId, reviewerName: collaboratorPageComments.authorName, createdAt: collaboratorPageComments.createdAt }).from(collaboratorPageComments).where(eq(collaboratorPageComments.bookId, access.book.id));
    if (access.role === "owner") {
      const familyComments = await db.select({ id: reviewComments.id, pageNumber: reviewComments.pageNumber, reviewerName: reviewComments.reviewerName, createdAt: reviewComments.createdAt }).from(reviewComments).innerJoin(sharedPreviewLinks, eq(reviewComments.sharedPreviewLinkId, sharedPreviewLinks.id)).where(eq(sharedPreviewLinks.bookId, access.book.id));
      comments = [...comments, ...familyComments];
    }
    return buildBookActivity(revisions, comments);
  }),

  getPrintReadiness: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return { pageCount: 0, unresolvedComments: 0, pagesReviewedAt: null, commentsResolvedAt: null, finalCheckedAt: null };
    const [pages, rows, comments] = await Promise.all([getBookPages(book.id), db.select().from(printReadinessChecklists).where(eq(printReadinessChecklists.bookId, book.id)).limit(1), db.select({ resolvedAt: reviewComments.resolvedAt }).from(reviewComments).innerJoin(sharedPreviewLinks, eq(reviewComments.sharedPreviewLinkId, sharedPreviewLinks.id)).where(eq(sharedPreviewLinks.bookId, book.id))]);
    return { pageCount: pages.length, unresolvedComments: comments.filter(comment => !comment.resolvedAt).length, pagesReviewedAt: rows[0]?.pagesReviewedAt ?? null, commentsResolvedAt: rows[0]?.commentsResolvedAt ?? null, finalCheckedAt: rows[0]?.finalCheckedAt ?? null };
  }),

  updatePrintReadiness: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), pagesReviewed: z.boolean(), commentsResolved: z.boolean(), finalChecked: z.boolean() })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const comments = await db.select({ resolvedAt: reviewComments.resolvedAt }).from(reviewComments).innerJoin(sharedPreviewLinks, eq(reviewComments.sharedPreviewLinkId, sharedPreviewLinks.id)).where(eq(sharedPreviewLinks.bookId, book.id));
    if (input.commentsResolved && comments.some(comment => !comment.resolvedAt)) throw new TRPCError({ code: "BAD_REQUEST", message: "Resolve all family comments before confirming this step." });
    if (!canConfirmPrintReadiness(input)) throw new TRPCError({ code: "BAD_REQUEST", message: "Review pages and resolve comments before final confirmation." });
    const values = { pagesReviewedAt: input.pagesReviewed ? new Date() : null, commentsResolvedAt: input.commentsResolved ? new Date() : null, finalCheckedAt: input.finalChecked ? new Date() : null };
    const current = await db.select().from(printReadinessChecklists).where(eq(printReadinessChecklists.bookId, book.id)).limit(1);
    if (current[0]) await db.update(printReadinessChecklists).set(values).where(eq(printReadinessChecklists.id, current[0].id));
    else await db.insert(printReadinessChecklists).values({ bookId: book.id, ownerId: ctx.user.id, ...values });
    return { success: true };
  }),

  listReviewAssignments: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return [];
    return db.select({ id: reviewAssignments.id, collaboratorId: reviewAssignments.collaboratorId, pageId: reviewAssignments.pageId, checklistItem: reviewAssignments.checklistItem, note: reviewAssignments.note, completedAt: reviewAssignments.completedAt, collaboratorEmail: bookCollaborators.email, collaboratorRole: bookCollaborators.role }).from(reviewAssignments).innerJoin(bookCollaborators, eq(reviewAssignments.collaboratorId, bookCollaborators.id)).where(eq(reviewAssignments.bookId, book.id)).orderBy(desc(reviewAssignments.createdAt));
  }),

  createReviewAssignment: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), collaboratorId: z.number().int().positive(), pageId: z.number().int().positive().nullable(), checklistItem: z.enum(["page review", "comments", "final design"]), note: z.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const collaborator = await db.select().from(bookCollaborators).where(and(eq(bookCollaborators.id, input.collaboratorId), eq(bookCollaborators.bookId, book.id), eq(bookCollaborators.status, "active"))).limit(1);
    if (!collaborator[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active collaborator for this assignment." });
    let pageBelongsToBook = true;
    if (input.pageId) { const page = await db.select({ id: bookPages.id }).from(bookPages).where(and(eq(bookPages.id, input.pageId), eq(bookPages.bookId, book.id))).limit(1); pageBelongsToBook = Boolean(page[0]); }
    if (!canCreateReviewAssignment({ isOwner: true, collaboratorStatus: collaborator[0].status, pageBelongsToBook })) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active collaborator and a page from this book." });
    const [result] = await db.insert(reviewAssignments).values({ bookId: book.id, ownerId: ctx.user.id, collaboratorId: input.collaboratorId, pageId: input.pageId, checklistItem: input.checklistItem, note: input.note?.trim() || null });
    await db.insert(collaborationNotifications).values({ recipientEmail: collaborator[0].email, bookId: book.id, notificationType: "access changed", message: `You have been assigned a ${input.checklistItem} task for “${book.title}”.` });
    return { id: Number(result.insertId) };
  }),

  completeReviewAssignment: protectedProcedure.input(z.object({ assignmentId: z.number().int().positive(), completed: z.boolean() })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db || !ctx.user.email) throw new TRPCError({ code: "NOT_FOUND" });
    const rows = await db.select({ id: reviewAssignments.id }).from(reviewAssignments).innerJoin(bookCollaborators, eq(reviewAssignments.collaboratorId, bookCollaborators.id)).where(and(eq(reviewAssignments.id, input.assignmentId), eq(bookCollaborators.email, normalizeCollaboratorEmail(ctx.user.email)), eq(bookCollaborators.status, "active"))).limit(1);
    if (!rows[0] || !canCompleteReviewAssignment({ assignmentEmail: ctx.user.email, userEmail: ctx.user.email, collaboratorStatus: "active" })) throw new TRPCError({ code: "NOT_FOUND" });
    await db.update(reviewAssignments).set({ completedAt: input.completed ? new Date() : null }).where(eq(reviewAssignments.id, rows[0].id));
    return { success: true };
  }),

  generateWatermarkedProof: protectedProcedure.use(rateLimit("proof", 10, 60_000)).input(z.object({ bookId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const pages = await getBookPages(book.id);
    const pageSnapshots = JSON.stringify(pages.map(page => ({ pageNumber: page.pageNumber, layout: page.layout, content: page.content })));
    const current = await db.select().from(proofApprovals).where(eq(proofApprovals.bookId, book.id)).limit(1);
    const proofVersion = (current[0]?.proofVersion ?? 0) + 1;
    if (current[0]) await db.update(proofApprovals).set({ proofVersion, approvedAt: null }).where(eq(proofApprovals.id, current[0].id));
    else await db.insert(proofApprovals).values({ bookId: book.id, ownerId: ctx.user.id, proofVersion });
    await db.insert(proofVersionSnapshots).values({ bookId: book.id, ownerId: ctx.user.id, proofVersion, pageSnapshots });
    return { proofVersion, proofDataUri: createWatermarkedProofPdf({ title: book.title, pages: pages.map(page => ({ pageNumber: page.pageNumber, layout: page.layout, content: page.content })) }) };
  }),

  listProofVersions: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return [];
    return db.select({ id: proofVersionSnapshots.id, proofVersion: proofVersionSnapshots.proofVersion, createdAt: proofVersionSnapshots.createdAt }).from(proofVersionSnapshots).where(eq(proofVersionSnapshots.bookId, book.id)).orderBy(desc(proofVersionSnapshots.proofVersion)).limit(12);
  }),

  getProofVersion: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), snapshotId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const rows = await db.select().from(proofVersionSnapshots).where(and(eq(proofVersionSnapshots.id, input.snapshotId), eq(proofVersionSnapshots.bookId, book.id))).limit(1);
    const snapshot = rows[0];
    if (!snapshot) throw new TRPCError({ code: "NOT_FOUND" });
    const pages = parseProofSnapshot(snapshot.pageSnapshots);
    return { proofVersion: snapshot.proofVersion, proofDataUri: createWatermarkedProofPdf({ title: book.title, pages }) };
  }),

  getProofVersionNote: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), snapshotId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return null;
    const snapshots = await db.select().from(proofVersionSnapshots).where(and(eq(proofVersionSnapshots.id, input.snapshotId), eq(proofVersionSnapshots.bookId, book.id))).limit(1);
    if (!snapshots[0]) throw new TRPCError({ code: "NOT_FOUND" });
    const notes = await db.select().from(proofVersionNotes).where(eq(proofVersionNotes.snapshotId, input.snapshotId)).limit(1);
    return notes[0] ?? null;
  }),

  saveProofVersionNote: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), snapshotId: z.number().int().positive(), note: z.string().trim().min(1).max(1000) })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const snapshots = await db.select().from(proofVersionSnapshots).where(and(eq(proofVersionSnapshots.id, input.snapshotId), eq(proofVersionSnapshots.bookId, book.id))).limit(1);
    if (!snapshots[0]) throw new TRPCError({ code: "NOT_FOUND" });
    const existing = await db.select().from(proofVersionNotes).where(eq(proofVersionNotes.snapshotId, input.snapshotId)).limit(1);
    if (existing[0]) await db.update(proofVersionNotes).set({ note: input.note.trim() }).where(eq(proofVersionNotes.id, existing[0].id));
    else await db.insert(proofVersionNotes).values({ snapshotId: input.snapshotId, bookId: book.id, ownerId: ctx.user.id, note: input.note.trim() });
    return { success: true };
  }),

  listProofNoteTemplates: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return [];
    const templates = await db.select().from(proofNoteTemplates).where(eq(proofNoteTemplates.ownerId, ctx.user.id)).orderBy(desc(proofNoteTemplates.updatedAt));
    return templates.filter(template => template.ownerId === ctx.user.id);
  }),

  saveProofNoteTemplate: protectedProcedure.input(z.object({ name: z.string().trim().min(1).max(80), category: proofTemplateCategorySchema, applicableBookType: z.string().trim().min(1).max(40), content: z.string().trim().min(1).max(1000) })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const [result] = await db.insert(proofNoteTemplates).values(buildOwnerProofNoteTemplate(ctx.user.id, input));
    return { id: Number(result.insertId) };
  }),

  deleteProofNoteTemplate: protectedProcedure.input(z.object({ templateId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const owned = await db.select({ id: proofNoteTemplates.id }).from(proofNoteTemplates).where(and(eq(proofNoteTemplates.id, input.templateId), eq(proofNoteTemplates.ownerId, ctx.user.id))).limit(1);
    if (!owned[0]) return { success: true, deleted: false };
    await db.delete(proofNoteTemplates).where(and(eq(proofNoteTemplates.id, input.templateId), eq(proofNoteTemplates.ownerId, ctx.user.id)));
    return { success: true, deleted: true };
  }),

  getProofApproval: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return null;
    const rows = await db.select().from(proofApprovals).where(eq(proofApprovals.bookId, book.id)).limit(1);
    return rows[0] ?? null;
  }),

  approveWatermarkedProof: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const checklist = await db.select().from(printReadinessChecklists).where(eq(printReadinessChecklists.bookId, book.id)).limit(1);
    if (!checklist[0]?.finalCheckedAt) throw new TRPCError({ code: "BAD_REQUEST", message: "Complete the ready-for-print checklist before proof approval." });
    const proof = await db.select().from(proofApprovals).where(eq(proofApprovals.bookId, book.id)).limit(1);
    if (!proof[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "Generate a watermarked proof before approval." });
    await db.update(proofApprovals).set({ approvedAt: new Date() }).where(eq(proofApprovals.id, proof[0].id));
    const handoff = await db.select().from(printVendorHandoffs).where(eq(printVendorHandoffs.bookId, book.id)).limit(1);
    if (handoff[0]) await db.update(printVendorHandoffs).set({ status: "proof approved" }).where(eq(printVendorHandoffs.id, handoff[0].id));
    else await db.insert(printVendorHandoffs).values({ bookId: book.id, ownerId: ctx.user.id, status: "proof approved" });
    return { success: true };
  }),

  getPrintHandoff: protectedProcedure.input(z.object({ bookId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return null;
    const rows = await db.select().from(printVendorHandoffs).where(eq(printVendorHandoffs.bookId, book.id)).limit(1);
    const handoff = rows[0];
    return handoff ? { ...handoff, steps: buildPrintHandoffSteps(handoff.status) } : null;
  }),

  updatePrintHandoffStatus: adminProcedure.input(z.object({ bookId: z.number().int().positive(), status: z.enum(["proof approved", "sent to vendor", "in production", "quality check", "shipped", "delivered"]), trackingReference: z.string().trim().max(160).optional() })).mutation(async ({ input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const bookRows = await db.select().from(books).where(eq(books.id, input.bookId)).limit(1);
    const book = bookRows[0];
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const existing = await db.select().from(printVendorHandoffs).where(eq(printVendorHandoffs.bookId, input.bookId)).limit(1);
    if (existing[0]) await db.update(printVendorHandoffs).set({ status: input.status, trackingReference: input.trackingReference ?? existing[0].trackingReference }).where(eq(printVendorHandoffs.id, existing[0].id));
    else await db.insert(printVendorHandoffs).values({ bookId: book.id, ownerId: book.ownerId, status: input.status, trackingReference: input.trackingReference });
    const owners = await db.select().from(users).where(eq(users.id, book.ownerId)).limit(1);
    if (owners[0]?.email) await db.insert(collaborationNotifications).values(buildCollaborationNotification({ recipientEmail: owners[0].email, bookId: book.id, notificationType: "print milestone", message: `Your book “${book.title}” is now ${input.status}.` }));
    return { success: true };
  }),

  listPrintHandoffsAdmin: adminProcedure.query(async () => {
    const db = await getDb();
    if (!db) return [];
    return db.select({ bookId: printVendorHandoffs.bookId, bookTitle: books.title, status: printVendorHandoffs.status, trackingReference: printVendorHandoffs.trackingReference, updatedAt: printVendorHandoffs.updatedAt }).from(printVendorHandoffs).innerJoin(books, eq(printVendorHandoffs.bookId, books.id)).orderBy(desc(printVendorHandoffs.updatedAt));
  }),

  listRevisionHistory: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), pageId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) return [];
    return db.select().from(pageRevisionHistory).where(and(eq(pageRevisionHistory.bookId, book.id), eq(pageRevisionHistory.pageId, input.pageId))).orderBy(desc(pageRevisionHistory.createdAt)).limit(25);
  }),

  rollbackRevision: protectedProcedure.input(z.object({ bookId: z.number().int().positive(), revisionId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const book = await getBookForOwner(input.bookId, ctx.user.id);
    if (!book) throw new TRPCError({ code: "NOT_FOUND" });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const revisions = await db.select().from(pageRevisionHistory).where(and(eq(pageRevisionHistory.id, input.revisionId), eq(pageRevisionHistory.bookId, book.id))).limit(1);
    const revision = revisions[0];
    if (!revision) throw new TRPCError({ code: "NOT_FOUND", message: "This revision is unavailable." });
    await db.transaction(async tx => {
      await tx.update(bookPages).set({ layout: revision.layout, content: revision.contentSnapshot }).where(and(eq(bookPages.id, revision.pageId), eq(bookPages.bookId, book.id)));
      await tx.insert(pageRevisionHistory).values(buildRollbackRevision({ bookId: book.id, pageId: revision.pageId, actorUserId: ctx.user.id, actorName: ctx.user.name ?? "Book owner", layout: revision.layout, contentSnapshot: revision.contentSnapshot }));
    });
    return { success: true, pageId: revision.pageId };
  }),

  listCollaborationNotifications: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db || !ctx.user.email) return [];
    return db.select().from(collaborationNotifications).where(eq(collaborationNotifications.recipientEmail, normalizeCollaboratorEmail(ctx.user.email))).orderBy(desc(collaborationNotifications.createdAt)).limit(30);
  }),

  markCollaborationNotificationRead: protectedProcedure.input(z.object({ notificationId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db || !ctx.user.email) throw new TRPCError({ code: "NOT_FOUND" });
    await db.update(collaborationNotifications).set({ readAt: new Date() }).where(and(eq(collaborationNotifications.id, input.notificationId), eq(collaborationNotifications.recipientEmail, normalizeCollaboratorEmail(ctx.user.email))));
    return { success: true };
  }),
});
