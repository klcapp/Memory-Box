import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), getBookForOwner: vi.fn(), getBookPages: vi.fn(), getPrivateAssetSummaries: vi.fn(), invokeLLM: vi.fn() }));

vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("./_core/llm", () => ({ invokeLLM: mocks.invokeLLM }));
vi.mock("./routers/liv", async importOriginal => ({
  ...(await importOriginal<typeof import("./routers/liv")>()),
  runMeteredAi: async (_owner: number, _feature: string, _selection: unknown, call: () => Promise<{ result: unknown }>) => (await call()).result,
}));
vi.mock("./books", () => ({
  getBookAccess: vi.fn(),
  getBookForOwner: mocks.getBookForOwner,
  getBookPageCount: vi.fn(async () => 0),
  getBookPages: mocks.getBookPages,
  getBooksForOwner: vi.fn(async () => []),
  getPrivateAssetSummaries: mocks.getPrivateAssetSummaries,
  getStoryAlternativesForOwner: vi.fn(async () => []),
  canEditBook: () => true,
}));

import { bookRouter } from "./routers/books";
import { getTemplate, personalise } from "../shared/bookTemplates";
import { parseRewrite } from "./bookWriter";

const user = { id: 7, openId: "owner", name: "Sam", email: "sam@example.test", loginMethod: "demo", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() };
// A fresh user per call keeps the per-user AI burst limit (8 a minute) out of these tests.
let nextUserId = 1000;
const caller = () => bookRouter.createCaller({ user: { ...user, id: nextUserId++ } } as never);
const template = getTemplate("occasion-birthday")!;

function createDb() {
  const writes: Array<[string, unknown]> = [];
  const db = {
    insert: () => ({ values: async (value: unknown) => { writes.push(["insert", value]); return [{ insertId: 100 + writes.length }]; } }),
    update: () => ({ set: (value: unknown) => ({ where: async () => { writes.push(["update", value]); return []; } }) }),
    transaction: async (callback: (tx: unknown) => Promise<void>) => callback(db),
  };
  return { db, writes };
}

const input = { bookId: 3, templateId: "occasion-birthday", characterName: "Zoë", characterAge: 5, audience: "girl" as const };
const pageTexts = (writes: Array<[string, unknown]>) => writes.filter(([, value]) => typeof value === "object" && value && "content" in value).map(([, value]) => (JSON.parse((value as { content: string }).content).blocks as Array<{ kind: string; content: string }>).find(block => block.kind === "text")?.content);

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.OPENAI_API_KEY;
  mocks.getBookForOwner.mockResolvedValue({ id: 3, ownerId: 7, title: "A book made just for you", bookType: "birthday", status: "draft", templateId: null });
  mocks.getBookPages.mockResolvedValue([]);
  mocks.getPrivateAssetSummaries.mockResolvedValue([{ id: 9, fileName: "secret-name.jpg", assetKind: "photo", width: 3000, height: 2000, createdAt: new Date() }]);
});
afterEach(() => { delete process.env.OPENAI_API_KEY; });

describe("making a book from a template", () => {
  it("uses the template's words with the name filled in when no AI key is set", async () => {
    const { db, writes } = createDb();
    mocks.getDb.mockResolvedValue(db);
    const result = await caller().makeFromTemplate(input);
    expect(result).toMatchObject({ pages: template.pages.length, aiWritten: false, keptPages: 0 });
    expect(mocks.invokeLLM).not.toHaveBeenCalled();
    expect(pageTexts(writes)[0]).toBe(personalise(template.pages[0].text, { name: "Zoë" }));
    expect(writes.find(([, value]) => (value as { title?: string }).title)?.[1]).toMatchObject({ title: "Happy birthday, Zoë!", templateId: "occasion-birthday", characterName: "Zoë", characterAge: 5 });
  });

  it("uses the AI's words when it answers well, and never sends file names", async () => {
    process.env.OPENAI_API_KEY = "test-key";
    const { db, writes } = createDb();
    mocks.getDb.mockResolvedValue(db);
    const aiPages = template.pages.map((_, index) => `AI page ${index + 1} for Zoë`);
    mocks.invokeLLM.mockResolvedValue({ choices: [{ message: { content: JSON.stringify({ pages: aiPages }) } }] });
    const result = await caller().makeFromTemplate({ ...input, notes: "Loves dinosaurs" });
    expect(result.aiWritten).toBe(true);
    expect(pageTexts(writes)[0]).toBe("AI page 1 for Zoë");
    const prompt = JSON.stringify(mocks.invokeLLM.mock.calls[0][0]);
    expect(prompt).toContain("Loves dinosaurs");
    expect(prompt).not.toContain("secret-name");
    expect(prompt).not.toContain("private-books");
  });

  it.each([
    ["the wrong number of pages", { choices: [{ message: { content: JSON.stringify({ pages: ["only one"] }) } }] }],
    ["something that isn't JSON", { choices: [{ message: { content: "Once upon a time" } }] }],
  ])("falls back to the template when the AI returns %s", async (_label, response) => {
    process.env.OPENAI_API_KEY = "test-key";
    const { db, writes } = createDb();
    mocks.getDb.mockResolvedValue(db);
    mocks.invokeLLM.mockResolvedValue(response);
    await expect(caller().makeFromTemplate(input)).resolves.toMatchObject({ aiWritten: false });
    expect(pageTexts(writes)[0]).toBe(personalise(template.pages[0].text, { name: "Zoë" }));
  });

  it("falls back to the template when the AI call fails", async () => {
    process.env.OPENAI_API_KEY = "test-key";
    const { db } = createDb();
    mocks.getDb.mockResolvedValue(db);
    mocks.invokeLLM.mockRejectedValue(new Error("network down"));
    await expect(caller().makeFromTemplate(input)).resolves.toMatchObject({ aiWritten: false, pages: template.pages.length });
  });

  it("asks before replacing pages, and then rewrites them in place", async () => {
    const { db, writes } = createDb();
    mocks.getDb.mockResolvedValue(db);
    const existing = Array.from({ length: 8 }, (_, index) => ({ id: 50 + index, pageNumber: index + 1, layout: "two-up", content: "{}" }));
    mocks.getBookPages.mockResolvedValue(existing);
    await expect(caller().makeFromTemplate(input)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(writes).toEqual([]);
    const result = await caller().makeFromTemplate({ ...input, replace: true });
    expect(result).toMatchObject({ pages: template.pages.length, keptPages: 8 - template.pages.length });
    expect(writes.filter(([kind, value]) => kind === "update" && "content" in (value as object))).toHaveLength(template.pages.length);
  });

  it("refuses other people's books, locked books and templates for another kind of book", async () => {
    const { db } = createDb();
    mocks.getDb.mockResolvedValue(db);
    mocks.getBookForOwner.mockResolvedValueOnce(undefined);
    await expect(caller().makeFromTemplate(input)).rejects.toMatchObject({ code: "NOT_FOUND" });
    mocks.getBookForOwner.mockResolvedValueOnce({ id: 3, ownerId: 7, title: "x", bookType: "birthday", status: "submitted" });
    await expect(caller().makeFromTemplate(input)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(caller().makeFromTemplate({ ...input, templateId: "album-first-year" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("reports whether AI writing is available", async () => {
    await expect(caller().writingStatus()).resolves.toEqual({ aiAvailable: false });
    process.env.OPENAI_API_KEY = "test-key";
    await expect(caller().writingStatus()).resolves.toEqual({ aiAvailable: true });
  });
});

describe("parseRewrite", () => {
  it("accepts exactly the expected number of non-empty, short pages", () => {
    expect(parseRewrite(JSON.stringify({ pages: ["a", "b"] }), 2)).toEqual(["a", "b"]);
    expect(parseRewrite(JSON.stringify({ pages: ["a", ""] }), 2)).toBeNull();
    expect(parseRewrite(JSON.stringify({ pages: ["a", "x".repeat(601)] }), 2)).toBeNull();
    expect(parseRewrite("nope", 2)).toBeNull();
  });
});
