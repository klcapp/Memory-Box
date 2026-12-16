import { describe, expect, it } from "vitest";
import { buildBookActivity, buildCollaborationNotification, buildPresenceRecord, buildReviewCommentRecord, buildRollbackRevision, canAcceptCollaboration, canConfirmPrintReadiness, collaboratorInviteSchema, hashReviewToken, hydrateReusableTemplate, isPresenceFresh, isReviewLinkAvailable, normalizeCollaboratorEmail, ownerReplyInputSchema, reviewCommentInputSchema } from "./routers/collaboration";
import { buildLivPageContext, LIV_SYSTEM_PROMPT, normalizeLivAnswer } from "./routers/liv";

describe("secure family review links and Liv guidance", () => {
  it("hashes review tokens instead of persisting the shareable token itself", () => {
    const token = "review-token-visible-only-once";
    expect(hashReviewToken(token)).not.toContain(token);
    expect(hashReviewToken(token)).toHaveLength(64);
  });

  it("rejects revoked and expired family review links", () => {
    const now = Date.parse("2026-08-22T00:00:00Z");
    expect(isReviewLinkAvailable({ expiresAt: new Date(now + 1_000), revokedAt: null }, now)).toBe(true);
    expect(isReviewLinkAvailable({ expiresAt: new Date(now - 1_000), revokedAt: null }, now)).toBe(false);
    expect(isReviewLinkAvailable({ expiresAt: new Date(now + 1_000), revokedAt: new Date(now) }, now)).toBe(false);
  });

  it("keeps Liv focused on guidance without claiming access to private images", () => {
    expect(LIV_SYSTEM_PROMPT).toContain("do not claim to see private images");
    expect(LIV_SYSTEM_PROMPT).toContain("Never request personal data");
  });

  it("hydrates a private saved template so it can be applied to another page", () => {
    const template = hydrateReusableTemplate({ id: 4, name: "Night-time collage", layout: "collage", blocks: JSON.stringify([{ id: "text-1", kind: "text", label: "Caption", content: "Sleep well." }]) });
    expect(template.name).toBe("Night-time collage");
    expect(template.layout).toBe("collage");
    expect(template.blocks[0]?.content).toBe("Sleep well.");
  });

  it("returns a non-empty Liv guidance message in the client response contract", () => {
    expect(normalizeLivAnswer("  Choose a collage for a photo-led page.  ")).toBe("Choose a collage for a photo-led page.");
    expect(() => normalizeLivAnswer("   ")).toThrow("Liv did not return a response.");
  });

  it("accepts bounded page-specific reviewer comments and rejects empty feedback", () => {
    const input = reviewCommentInputSchema.parse({ token: "a".repeat(24), page: 3, reviewerName: " Auntie Jo ", comment: " Could we add a bedtime line here? " });
    expect(input.page).toBe(3);
    expect(buildReviewCommentRecord(9, input)).toEqual({ sharedPreviewLinkId: 9, pageNumber: 3, reviewerName: "Auntie Jo", comment: "Could we add a bedtime line here?" });
    expect(() => reviewCommentInputSchema.parse({ token: "a".repeat(24), page: 3, comment: "   " })).toThrow();
  });

  it("builds Liv page context from written blocks without image assumptions", () => {
    const context = buildLivPageContext({ bookType: "children's storybook", pageNumber: 2, layout: "comic", textBlocks: ["The kite rose high."], familyComments: ["Could this page have a gentler closing?"] });
    expect(context).toContain("comic layout");
    expect(context).toContain("The kite rose high.");
    expect(context).toContain("Could this page have a gentler closing?");
    expect(context).toContain("Do not assume or invent details about image content");
  });

  it("includes recent collaboration activity in Liv’s final-polish context without image assumptions", () => {
    const context = buildLivPageContext({ bookType: "photo album", pageNumber: 3, layout: "collage", textBlocks: [], familyComments: [], collaborationActivity: ["Ari updated a collage layout"] });
    expect(context).toContain("Recent collaboration changes: Ari updated a collage layout");
    expect(context).toContain("Do not assume or invent details about image content");
  });

  it("accepts a bounded owner reply and rejects blank replies", () => {
    expect(ownerReplyInputSchema.parse({ commentId: 18, reply: "Thank you — I will soften the ending." }).commentId).toBe(18);
    expect(() => ownerReplyInputSchema.parse({ commentId: 18, reply: " " })).toThrow();
  });

  it("normalizes collaborator invitations and limits them to editable roles", () => {
    expect(normalizeCollaboratorEmail("  FAMILY@Example.com ")).toBe("family@example.com");
    expect(collaboratorInviteSchema.parse({ bookId: 7, email: "family@example.com", role: "editor" }).role).toBe("editor");
    expect(() => collaboratorInviteSchema.parse({ bookId: 7, email: "family@example.com", role: "owner" })).toThrow();
  });

  it("allows only the invited email to accept an active collaboration invitation", () => {
    expect(canAcceptCollaboration({ status: "invited", email: "family@example.com", userEmail: "FAMILY@example.com" })).toBe(true);
    expect(canAcceptCollaboration({ status: "active", email: "family@example.com", userEmail: "family@example.com" })).toBe(false);
    expect(canAcceptCollaboration({ status: "removed", email: "family@example.com", userEmail: "family@example.com" })).toBe(false);
    expect(canAcceptCollaboration({ status: "invited", email: "family@example.com", userEmail: "other@example.com" })).toBe(false);
  });

  it("marks current collaborator presence as fresh and normalizes personal notifications", () => {
    const now = Date.now();
    expect(isPresenceFresh(new Date(now - 20_000), now)).toBe(true);
    expect(isPresenceFresh(new Date(now - 46_000), now)).toBe(false);
    expect(buildCollaborationNotification({ recipientEmail: " FAMILY@EXAMPLE.COM ", bookId: 3, notificationType: "invitation", message: " You have a new invite. " })).toMatchObject({ recipientEmail: "family@example.com", message: "You have a new invite." });
  });

  it("builds the same presence and snapshot contracts used by heartbeat and owner rollback routes", () => {
    expect(buildPresenceRecord({ pageId: 9, displayName: "  Nana  ", cursorX: 1201, cursorY: -4 })).toMatchObject({ pageId: 9, displayName: "Nana", cursorX: 1000, cursorY: 0 });
    expect(buildRollbackRevision({ bookId: 4, pageId: 9, actorUserId: 1, actorName: "  ", layout: "freeform", contentSnapshot: '{"blocks":[]}' })).toMatchObject({ action: "reverted", actorName: "Book owner", layout: "freeform" });
  });

  it("summarizes edits, layout changes, and family feedback into one recent activity stream", () => {
    const now = new Date();
    const earlier = new Date(now.getTime() - 1_000);
    expect(buildBookActivity([{ id: 1, pageId: 2, actorName: "Ari", action: "updated", layout: "collage", createdAt: earlier }], [{ id: 3, pageNumber: 2, reviewerName: "Nana", createdAt: now }]).map(item => item.type)).toEqual(["comment", "edit"]);
  });

  it("requires page review and resolved comments before final print readiness confirmation", () => {
    expect(canConfirmPrintReadiness({ pagesReviewed: true, commentsResolved: true, finalChecked: true })).toBe(true);
    expect(canConfirmPrintReadiness({ pagesReviewed: true, commentsResolved: false, finalChecked: true })).toBe(false);
  });
});
