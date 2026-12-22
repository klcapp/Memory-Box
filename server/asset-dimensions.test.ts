import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), getBookForOwner: vi.fn(), getPrivateAssetSummaries: vi.fn(), storagePut: vi.fn() }));

vi.mock("./db", () => ({ getDb: mocks.getDb }));
vi.mock("./storage", () => ({ storagePut: mocks.storagePut }));
vi.mock("./assetCrypto", () => ({ encryptPrivateAsset: (bytes: Buffer) => Buffer.concat([Buffer.from("MBK1"), bytes]) }));
vi.mock("./books", () => ({
  getBookAccess: vi.fn(),
  getBookForOwner: mocks.getBookForOwner,
  getBookPageCount: vi.fn(async () => 1),
  getBookPages: vi.fn(async () => []),
  getBooksForOwner: vi.fn(async () => []),
  getPrivateAssetSummaries: mocks.getPrivateAssetSummaries,
  getStoryAlternativesForOwner: vi.fn(async () => []),
  canEditBook: () => true,
}));

import { assetRouter, bookRouter } from "./routers/books";

const user = { id: 7, openId: "owner", name: "Sam", email: "sam@example.test", loginMethod: "demo", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() };
const ctx = { user } as never;

function smallPng(width: number, height: number) {
  const bytes = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getBookForOwner.mockResolvedValue({ id: 3, ownerId: 7, title: "Our year", bookType: "photo album", status: "draft", printSize: "A4" });
  mocks.storagePut.mockImplementation(async (key: string) => ({ key, url: "/never-sent" }));
});

describe("asset pixel size", () => {
  it("reads the size before encrypting and stores it with the asset", async () => {
    const inserts: Array<Record<string, unknown>> = [];
    mocks.getDb.mockResolvedValue({
      select: () => ({ from: () => ({ where: async () => [{ assetCount: 0 }] }) }),
      insert: () => ({ values: async (value: Record<string, unknown>) => { inserts.push(value); return [{ insertId: 41 }]; } }),
    });
    const dataUrl = `data:image/png;base64,${smallPng(640, 480).toString("base64")}`;
    const result = await assetRouter.createCaller(ctx).upload({ bookId: 3, fileName: "tiny.png", mimeType: "image/png", assetKind: "photo", dataUrl });
    expect(inserts[0]).toMatchObject({ width: 640, height: 480 });
    expect(mocks.storagePut.mock.calls[0][1].subarray(0, 4).toString()).toBe("MBK1");
    expect(result).toEqual({ success: true, fileName: "tiny.png", assetId: 41, width: 640, height: 480 });
    expect(result).not.toHaveProperty("storageKey");
  });

  it("gives the owner each asset's size but never its storage key", async () => {
    mocks.getDb.mockResolvedValue({});
    mocks.getPrivateAssetSummaries.mockResolvedValue([{ id: 41, fileName: "tiny.png", assetKind: "photo", width: 640, height: 480, createdAt: new Date(), storageKey: "private-books/7/3/secret" }]);
    const preview = await bookRouter.createCaller(ctx).getProtectedPreview({ bookId: 3 });
    expect(preview.assets[0]).toMatchObject({ id: 41, width: 640, height: 480 });
    expect(JSON.stringify(preview)).not.toContain("private-books");
  });
});
