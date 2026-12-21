import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), getBookAccess: vi.fn(), getBookForOwner: vi.fn(), getBookPages: vi.fn(), invokeLLM: vi.fn() }));

vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("./books", () => ({ getBookAccess: mocks.getBookAccess, getBookForOwner: mocks.getBookForOwner, getBookPages: mocks.getBookPages, canEditBook: (role: string) => role === "owner" || role === "editor" }));
vi.mock("./_core/llm", () => ({ invokeLLM: mocks.invokeLLM }));

import { collaborationRouter } from "./routers/collaboration";
import { livRouter, normalizeLivTemplateRecommendation } from "./routers/liv";

function query(value: unknown) {
  return { limit: async () => value, orderBy: () => query(value), then: (resolve: (result: unknown) => unknown) => Promise.resolve(value).then(resolve) };
}

function createDb(selectValues: unknown[]) {
  const inserts: unknown[] = [];
  const updates: unknown[] = [];
  const deletes: unknown[] = [];
  const next = () => selectValues.shift() ?? [];
  const db = {
    select: () => ({ from: () => ({ where: () => query(next()), innerJoin: () => ({ where: () => query(next()) }) }) }),
    insert: () => ({ values: async (value: unknown) => { inserts.push(value); return [{ insertId: 1 }]; } }),
    update: () => ({ set: (value: unknown) => ({ where: async () => { updates.push(value); return []; } }) }),
    delete: () => ({ where: async (value: unknown) => { deletes.push(value); return []; } }),
    transaction: async (callback: (tx: typeof db) => Promise<void>) => callback(db),
  };
  return { db, inserts, updates, deletes };
}

function caller() {
  return collaborationRouter.createCaller({ user: { id: 7, openId: "collab-user", name: "Ari Lane", email: "ari@example.com", loginMethod: "manus", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() }, req: {} as never, res: {} as never });
}

function adminCaller() {
  return collaborationRouter.createCaller({ user: { id: 1, openId: "admin-user", name: "Studio Admin", email: "admin@example.com", loginMethod: "manus", role: "admin", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() }, req: {} as never, res: {} as never });
}

function otherCaller() {
  return collaborationRouter.createCaller({ user: { id: 8, openId: "other-user", name: "Morgan Hill", email: "morgan@example.com", loginMethod: "manus", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() }, req: {} as never, res: {} as never });
}

function livCaller() {
  return livRouter.createCaller({ user: { id: 7, openId: "collab-user", name: "Ari Lane", email: "ari@example.com", loginMethod: "manus", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() }, req: {} as never, res: {} as never });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getBookAccess.mockResolvedValue({ book: { id: 4, ownerId: 1, title: "Little Days", bookType: "photo album" }, role: "editor" });
  mocks.getBookForOwner.mockResolvedValue({ id: 4, ownerId: 7, title: "Little Days" });
  mocks.getBookPages.mockResolvedValue([]);
});

describe("collaboration activity routes", () => {
  it("records a presence heartbeat and lists current page participants", async () => {
    const first = createDb([[]]);
    mocks.getDb.mockResolvedValue(first.db);
    await caller().heartbeatPresence({ bookId: 4, pageId: null });
    expect(first.inserts[0]).toMatchObject({ bookId: 4, userId: 7, displayName: "Ari Lane" });

    const current = createDb([[{ userId: 7, displayName: "Ari Lane", pageId: null, lastSeenAt: new Date() }]]);
    mocks.getDb.mockResolvedValue(current.db);
    await expect(caller().listPresence({ bookId: 4, pageId: null })).resolves.toHaveLength(1);
  });

  it("lists revisions, restores a revision for an owner, and marks an owned notification as read", async () => {
    const revision = { id: 9, bookId: 4, pageId: 6, layout: "freeform", contentSnapshot: '{"blocks":[]}', actorName: "Ari Lane", actorUserId: 7, action: "updated", createdAt: new Date() };
    const history = createDb([[revision], [revision]]);
    mocks.getDb.mockResolvedValue(history.db);
    await expect(caller().listRevisionHistory({ bookId: 4, pageId: 6 })).resolves.toHaveLength(1);

    await caller().rollbackRevision({ bookId: 4, revisionId: 9 });
    expect(history.updates[0]).toMatchObject({ layout: "freeform", content: '{"blocks":[]}' });
    expect(history.inserts[0]).toMatchObject({ action: "reverted", pageId: 6 });

    const notifications = createDb([]);
    mocks.getDb.mockResolvedValue(notifications.db);
    await caller().markCollaborationNotificationRead({ notificationId: 3 });
    expect(notifications.updates[0]).toHaveProperty("readAt");
  });

  it("lets an owner create an active-collaborator review assignment and lets that collaborator complete it", async () => {
    const assignment = createDb([[{ id: 12, bookId: 4, email: "ari@example.com", status: "active", role: "editor" }], [{ id: 6 }]]);
    mocks.getDb.mockResolvedValue(assignment.db);
    await expect(caller().createReviewAssignment({ bookId: 4, collaboratorId: 12, pageId: 6, checklistItem: "page review", note: "Check this spread" })).resolves.toEqual({ id: 1 });
    expect(assignment.inserts[0]).toMatchObject({ bookId: 4, collaboratorId: 12, pageId: 6, checklistItem: "page review" });

    const completion = createDb([[{ id: 1 }]]);
    mocks.getDb.mockResolvedValue(completion.db);
    await expect(caller().completeReviewAssignment({ assignmentId: 1, completed: true })).resolves.toEqual({ success: true });
    expect(completion.updates[0]).toHaveProperty("completedAt");
  });

  it("rejects review assignment to inactive collaborators and completion by non-assignees", async () => {
    const inactive = createDb([[{ id: 12, bookId: 4, email: "ari@example.com", status: "invited", role: "editor" }], [{ id: 6 }]]);
    mocks.getDb.mockResolvedValue(inactive.db);
    await expect(caller().createReviewAssignment({ bookId: 4, collaboratorId: 12, pageId: 6, checklistItem: "page review" })).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const nonAssignee = createDb([[]]);
    mocks.getDb.mockResolvedValue(nonAssignee.db);
    await expect(caller().completeReviewAssignment({ assignmentId: 1, completed: true })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lists and retrieves persisted proof versions only for the book owner", async () => {
    const snapshot = { id: 22, bookId: 4, ownerId: 7, proofVersion: 2, pageSnapshots: JSON.stringify([{ pageNumber: 1, layout: "story spread", content: "{\"blocks\":[]}" }]), createdAt: new Date() };
    const list = createDb([[snapshot]]);
    mocks.getDb.mockResolvedValue(list.db);
    await expect(caller().listProofVersions({ bookId: 4 })).resolves.toHaveLength(1);

    const read = createDb([[snapshot]]);
    mocks.getDb.mockResolvedValue(read.db);
    const result = await caller().getProofVersion({ bookId: 4, snapshotId: 22 });
    expect(result.proofVersion).toBe(2);
    expect(result.proofDataUri.startsWith("data:application/pdf;base64,")).toBe(true);
  });

  it("retrieves and saves a private owner note for a proof version", async () => {
    const snapshot = { id: 22, bookId: 4, ownerId: 7, proofVersion: 2, pageSnapshots: "[]", createdAt: new Date() };
    const note = { id: 8, snapshotId: 22, bookId: 4, ownerId: 7, note: "Check the cover spacing.", createdAt: new Date(), updatedAt: new Date() };
    const read = createDb([[snapshot], [note]]);
    mocks.getDb.mockResolvedValue(read.db);
    await expect(caller().getProofVersionNote({ bookId: 4, snapshotId: 22 })).resolves.toMatchObject({ note: "Check the cover spacing." });

    const save = createDb([[snapshot], []]);
    mocks.getDb.mockResolvedValue(save.db);
    await expect(caller().saveProofVersionNote({ bookId: 4, snapshotId: 22, note: "Approve after title adjustment." })).resolves.toEqual({ success: true });
    expect(save.inserts[0]).toMatchObject({ snapshotId: 22, ownerId: 7, note: "Approve after title adjustment." });
  });

  it("reads owner handoff progress and lets administrators update a vendor milestone", async () => {
    const handoff = { id: 3, bookId: 4, ownerId: 7, status: "in production" as const, trackingReference: null, createdAt: new Date(), updatedAt: new Date() };
    const current = createDb([[handoff]]);
    mocks.getDb.mockResolvedValue(current.db);
    const progress = await caller().getPrintHandoff({ bookId: 4 });
    expect(progress?.steps.find(step => step.key === "in production")?.current).toBe(true);

    const update = createDb([[{ id: 4, ownerId: 7, title: "Little Days" }], [handoff], [{ email: "ari@example.com" }]]);
    mocks.getDb.mockResolvedValue(update.db);
    await expect(adminCaller().updatePrintHandoffStatus({ bookId: 4, status: "shipped", trackingReference: "MB-123" })).resolves.toEqual({ success: true });
    expect(update.updates[0]).toMatchObject({ status: "shipped", trackingReference: "MB-123" });
    expect(update.inserts[0]).toMatchObject({ recipientEmail: "ari@example.com", notificationType: "print milestone" });
  });

  it("scopes custom proof templates to the owner for saving and deletion", async () => {
    const save = createDb([]);
    mocks.getDb.mockResolvedValue(save.db);
    await expect(caller().saveProofNoteTemplate({ name: "My cover check", category: "cover and layout", applicableBookType: "photo album", content: "Please check the cover balance before approval." })).resolves.toEqual({ id: 1 });
    expect(save.inserts[0]).toMatchObject({ ownerId: 7, name: "My cover check", category: "cover and layout" });

    const ownTemplate = { id: 44, ownerId: 7, name: "My cover check", category: "cover and layout", applicableBookType: "photo album", content: "Please check the cover balance." };
    const listing = createDb([[ownTemplate, { ...ownTemplate, id: 45, ownerId: 8 }]]);
    mocks.getDb.mockResolvedValue(listing.db);
    await expect(caller().listProofNoteTemplates()).resolves.toEqual([ownTemplate]);

    const remove = createDb([[]]);
    mocks.getDb.mockResolvedValue(remove.db);
    await expect(otherCaller().deleteProofNoteTemplate({ templateId: 44 })).resolves.toEqual({ success: true, deleted: false });
    expect(remove.deletes).toHaveLength(0);
  });

  it("normalizes Liv proof template recommendations and uses a safe fallback", async () => {
    expect(normalizeLivTemplateRecommendation('{"templateName":"Cover refinement","reason":"The cover changed recently."}', ["Cover refinement", "Typography check"])).toEqual({ templateName: "Cover refinement", reason: "The cover changed recently." });
    expect(normalizeLivTemplateRecommendation("not json", ["Cover refinement"])).toMatchObject({ templateName: "Cover refinement" });
    mocks.invokeLLM.mockResolvedValue({ choices: [{ message: { content: '{"templateName":"Typography check","reason":"Text was updated."}' } }] });
    await expect(livCaller().recommendProofNote({ bookType: "children's storybook", recentEdits: ["Milo updated the story text"], templates: [{ name: "Typography check", category: "copy and typography", content: "Review the line breaks." }] })).resolves.toEqual({ templateName: "Typography check", reason: "Text was updated." });

    mocks.invokeLLM.mockRejectedValue(new Error("Service unavailable"));
    await expect(livCaller().recommendProofNote({ bookType: "photo album", recentEdits: ["Jamie updated a collage"], templates: [{ name: "Cover refinement", category: "cover and layout", content: "Review the cover balance." }] })).resolves.toMatchObject({ templateName: "Cover refinement" });
  });

  it("invites a first-time collaborator and still refuses a duplicate invitation", async () => {
    mocks.getBookForOwner.mockResolvedValue({ id: 4, ownerId: 7, title: "Our summer" });
    const fresh = createDb([[]]);
    mocks.getDb.mockResolvedValue(fresh.db);
    await expect(caller().inviteCollaborator({ bookId: 4, email: "new.person@example.com", role: "editor" })).resolves.toMatchObject({ status: "invited" });
    expect(fresh.inserts[0]).toMatchObject({ email: "new.person@example.com", status: "invited" });

    const duplicate = createDb([[{ id: 12, bookId: 4, email: "new.person@example.com", status: "invited", role: "editor" }]]);
    mocks.getDb.mockResolvedValue(duplicate.db);
    await expect(caller().inviteCollaborator({ bookId: 4, email: "new.person@example.com", role: "editor" })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
