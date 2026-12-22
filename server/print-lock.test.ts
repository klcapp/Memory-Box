import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), getBookAccess: vi.fn(), getBookForOwner: vi.fn(), getBookPageCount: vi.fn() }));

vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("./books", () => ({
  getBookAccess: mocks.getBookAccess,
  getBookForOwner: mocks.getBookForOwner,
  getBookPageCount: mocks.getBookPageCount,
  getBookPages: vi.fn(async () => []),
  getBooksForOwner: vi.fn(async () => []),
  getPrivateAssetSummaries: vi.fn(async () => []),
  getStoryAlternativesForOwner: vi.fn(async () => []),
  canEditBook: (role: string) => role === "owner" || role === "editor",
}));

import { isWithPrintDesk } from "./bookTypes";
import { bookRouter } from "./routers/books";

function createDb() {
  const writes: unknown[] = [];
  const db = {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ id: 3 }] }) }) }),
    insert: () => ({ values: async (value: unknown) => { writes.push(["insert", value]); return [{ insertId: 1 }]; } }),
    update: () => ({ set: (value: unknown) => ({ where: async () => { writes.push(["update", value]); return []; } }) }),
    transaction: async (callback: (tx: typeof db) => Promise<void>) => callback(db),
  };
  return { db, writes };
}

const caller = () => bookRouter.createCaller({ user: { id: 7, openId: "owner", name: "Sam", email: "sam@example.test", loginMethod: "demo", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() } } as never);

function bookWith(status: string, bookType = "photo album") {
  const book = { id: 3, ownerId: 7, title: "Our year", bookType, status };
  mocks.getBookForOwner.mockResolvedValue(book);
  mocks.getBookAccess.mockResolvedValue({ book, role: "owner" });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getBookPageCount.mockResolvedValue(4);
});

describe("books at the print desk", () => {
  it("treats submitted and in-production books as with the print desk", () => {
    expect(isWithPrintDesk("submitted")).toBe(true);
    expect(isWithPrintDesk("in production")).toBe(true);
    expect(isWithPrintDesk("draft")).toBe(false);
    expect(isWithPrintDesk("ready for order")).toBe(false);
  });

  it("does not send an in-production book again or change its status", async () => {
    const { db, writes } = createDb();
    mocks.getDb.mockResolvedValue(db);
    bookWith("in production");
    await expect(caller().submitOrder({ bookId: 3 })).resolves.toMatchObject({ alreadySubmitted: true });
    expect(writes).toEqual([]);
  });

  it("refuses edits once a book is with the print desk", async () => {
    const { db, writes } = createDb();
    mocks.getDb.mockResolvedValue(db);
    bookWith("submitted");
    await expect(caller().update({ bookId: 3, bookType: "photo album", title: "Changed" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(caller().addPage({ bookId: 3, layout: "two-up", content: "" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(caller().updatePage({ bookId: 3, pageId: 3, layout: "two-up", content: "x" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(writes).toEqual([]);
  });

  it("won't send a photo album with no pages", async () => {
    const { db, writes } = createDb();
    mocks.getDb.mockResolvedValue(db);
    bookWith("draft");
    mocks.getBookPageCount.mockResolvedValue(0);
    await expect(caller().submitOrder({ bookId: 3 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(writes).toEqual([]);
  });

  it("still sends a finished draft", async () => {
    const { db, writes } = createDb();
    mocks.getDb.mockResolvedValue(db);
    bookWith("draft");
    await expect(caller().submitOrder({ bookId: 3 })).resolves.toMatchObject({ alreadySubmitted: false });
    expect(writes[0]).toEqual(["update", { status: "submitted" }]);
  });
});
