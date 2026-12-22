import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProtectedFrame, encryptPrivateAsset } from "./routers/books";

describe("private book asset protection", () => {
  beforeEach(() => {
    vi.stubEnv("ASSET_ENCRYPTION_KEY", "test-asset-key");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("encrypts uploaded source bytes before they can be persisted", () => {
    const source = Buffer.from("private-child-image-bytes");
    const encrypted = encryptPrivateAsset(source);

    expect(encrypted.subarray(0, 4).toString()).toBe("MBK1");
    expect(encrypted.equals(source)).toBe(false);
    expect(encrypted.toString("utf8")).not.toContain("private-child-image-bytes");
  });

  it("creates a server-rendered preview frame that contains a watermark but no raw asset URL", () => {
    const dataUri = createProtectedFrame({
      title: "The day we met the moon",
      dedication: "For Eden",
      bookType: "bedtime",
      coverColor: "navy",
      page: 1,
      pageCount: 3,
      assetCount: 2,
    });
    const svg = decodeURIComponent(dataUri.split(",")[1] ?? "");

    expect(dataUri.startsWith("data:image/svg+xml")).toBe(true);
    expect(svg).toContain("MEMORYBOOK PREVIEW");
    expect(svg).toContain("The day we met the moon");
    expect(svg).not.toContain("/manus-storage/");
    expect(svg).not.toContain("/storage/");
  });

  it("draws a valid preview for book types with an apostrophe", () => {
    const dataUri = createProtectedFrame({ title: "Nana's kite", dedication: null, bookType: "children's storybook", coverColor: "forest", page: 1, pageCount: 2, assetCount: 0 });
    const svg = decodeURIComponent(dataUri.split(",")[1] ?? "");

    // Entities must stay lower case: "&APOS;" is not valid XML and breaks the image.
    expect(svg).not.toMatch(/&[A-Z]+;/);
    expect(svg).toContain("Children&apos;s storybook");
    expect(svg).toContain("Nana&apos;s kite");
  });
});
