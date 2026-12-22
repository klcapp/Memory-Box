import { describe, expect, it } from "vitest";
import { readImageDimensions } from "./imageDimensions";
import { checkPrintResolution, effectiveDpi, imageAreaMm, resolutionLevel } from "../shared/printResolution";

function png(width: number, height: number) {
  const bytes = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

function jpeg(width: number, height: number, sofMarker = 0xc0) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, ...Buffer.from("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const dht = Buffer.from([0xff, 0xc4, 0x00, 0x04, 0x00, 0x00]); // C4 is not a frame and must be skipped
  const sof = Buffer.from([0xff, sofMarker, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, dht, Buffer.from([0xff]) /* fill byte */, sof, Buffer.from([0xff, 0xd9])]);
}

function riff(chunk: string, payload: number[]) {
  const body = Buffer.alloc(Math.max(payload.length, 14));
  Buffer.from(payload).copy(body);
  const bytes = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.from(chunk), Buffer.alloc(4), body]);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.writeUInt32LE(body.length, 16);
  return bytes;
}

function webpLossy(width: number, height: number) {
  return riff("VP8 ", [0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a, width & 0xff, (width >> 8) & 0x3f, height & 0xff, (height >> 8) & 0x3f]);
}

function webpLossless(width: number, height: number) {
  const w = width - 1, h = height - 1;
  const bits = w | (h << 14); // 28 bits, little-endian after the 0x2F signature
  return riff("VP8L", [0x2f, bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, (bits >>> 24) & 0x0f]);
}

function webpExtended(width: number, height: number) {
  const w = width - 1, h = height - 1;
  return riff("VP8X", [0x10, 0, 0, 0, w & 0xff, (w >> 8) & 0xff, (w >> 16) & 0xff, h & 0xff, (h >> 8) & 0xff, (h >> 16) & 0xff]);
}

describe("readImageDimensions", () => {
  it("reads PNG IHDR", () => {
    expect(readImageDimensions(png(4032, 3024), "image/png")).toEqual({ width: 4032, height: 3024 });
  });

  it("reads baseline and progressive JPEG frames, skipping non-frame markers", () => {
    expect(readImageDimensions(jpeg(1200, 800), "image/jpeg")).toEqual({ width: 1200, height: 800 });
    expect(readImageDimensions(jpeg(640, 480, 0xc2), "image/jpeg")).toEqual({ width: 640, height: 480 });
  });

  it("reads all three WebP variants", () => {
    expect(readImageDimensions(webpLossy(1024, 768), "image/webp")).toEqual({ width: 1024, height: 768 });
    expect(readImageDimensions(webpLossless(3000, 2000), "image/webp")).toEqual({ width: 3000, height: 2000 });
    expect(readImageDimensions(webpExtended(5000, 7000), "image/webp")).toEqual({ width: 5000, height: 7000 });
  });

  it("returns null for truncated, mismatched or nonsense headers instead of throwing", () => {
    expect(readImageDimensions(png(10, 10).subarray(0, 20), "image/png")).toBeNull();
    expect(readImageDimensions(jpeg(10, 10).subarray(0, 30), "image/jpeg")).toBeNull();
    expect(readImageDimensions(png(10, 10), "image/jpeg")).toBeNull();
    expect(readImageDimensions(png(0, 10), "image/png")).toBeNull();
    expect(readImageDimensions(Buffer.from("not an image at all, just some text"), "image/webp")).toBeNull();
    expect(readImageDimensions(Buffer.alloc(0), "image/gif")).toBeNull();
  });
});

describe("print resolution", () => {
  it("measures the picture's area from the layout and print size", () => {
    expect(imageAreaMm({ printSize: "A4", layout: "full image" })).toEqual({ width: 297, height: 210 });
    expect(imageAreaMm({ printSize: "A3", layout: "two-up" })).toEqual({ width: 210, height: 297 });
    expect(imageAreaMm({ printSize: "A4", layout: "freeform", position: { w: 50, h: 50 } })).toEqual({ width: 148.5, height: 105 });
  });

  it("uses the tighter side for photos that fill their frame, and the looser for drawings shown whole", () => {
    const area = { width: 254, height: 254 }; // 10 x 10 inches
    expect(effectiveDpi({ width: 3000, height: 1000 }, area, "fill")).toBe(100);
    expect(effectiveDpi({ width: 3000, height: 1000 }, area, "whole")).toBe(300);
  });

  it("puts the thresholds at 150 (soft) and 100 (blurry)", () => {
    expect(resolutionLevel(150)).toBe("ok");
    expect(resolutionLevel(149)).toBe("soft");
    expect(resolutionLevel(100)).toBe("soft");
    expect(resolutionLevel(99)).toBe("blurry");
  });

  it("flags a small photo on a full A4 page and clears it on a smaller layout", () => {
    const small = { width: 1200, height: 800, assetKind: "photo" };
    expect(checkPrintResolution({ ...small, printSize: "A4", layout: "full image" })).toMatchObject({ level: "blurry", dpi: 97 });
    expect(checkPrintResolution({ ...small, printSize: "A4", layout: "collage" })).toMatchObject({ level: "ok" });
    expect(checkPrintResolution({ width: 1600, height: 1100, printSize: "A4", layout: "full image" })).toMatchObject({ level: "soft" });
    expect(checkPrintResolution({ width: 3000, height: 2000, printSize: "A4", layout: "full image" })).toMatchObject({ level: "ok", fix: "" });
  });

  it("gets stricter on A3 than A4", () => {
    const photo = { width: 2400, height: 1600, printSize: "A4" as const, layout: "full image" };
    expect(checkPrintResolution(photo)?.level).toBe("ok");
    expect(checkPrintResolution({ ...photo, printSize: "A3" })?.level).toBe("soft");
  });

  it("never suggests cropping a child's drawing, and says nothing when the size is unknown", () => {
    const drawing = checkPrintResolution({ width: 400, height: 600, assetKind: "illustration", printSize: "A4", layout: "full image" });
    expect(drawing?.level).toBe("blurry");
    expect(drawing?.fix).not.toMatch(/crop/i);
    expect(drawing?.fix).toMatch(/drawing/);
    expect(checkPrintResolution({ width: null, height: null, printSize: "A4", layout: "full image" })).toBeNull();
  });
});
