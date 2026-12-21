import express from "express";
import type { AddressInfo } from "node:net";
import { request, type Server } from "node:http";
import { PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { isSafeStorageKey, setStorageClientForTests, storageGet, storageGetSignedUrl, storagePut } from "./storage";
import { registerStorageProxy, storageAccess } from "./_core/storageProxy";
import { sdk } from "./_core/sdk";

const send = vi.fn(async (_command: unknown) => ({}));
const presign = vi.fn(async (_client: unknown, command: GetObjectCommand, _options?: { expiresIn?: number }) =>
  `https://bucket.r2.example/${command.input.Key}?X-Amz-Signature=test`
);

let server: Server;

// Sends the path byte-for-byte (fetch would normalise "%2E%2E" segments first).
function rawGet(path: string): Promise<number> {
  const { port } = server.address() as AddressInfo;
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method: "GET" }, res => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.end();
  });
}
let baseUrl: string;

beforeAll(async () => {
  const app = express();
  registerStorageProxy(app);
  await new Promise<void>(resolve => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

beforeEach(() => {
  vi.stubEnv("S3_ENDPOINT", "https://account.r2.cloudflarestorage.com");
  vi.stubEnv("S3_BUCKET", "memorybook-test");
  vi.stubEnv("S3_ACCESS_KEY_ID", "test-access");
  vi.stubEnv("S3_SECRET_ACCESS_KEY", "test-secret");
  send.mockClear();
  presign.mockClear();
  setStorageClientForTests({ send } as never, presign as never);
});

afterEach(() => {
  setStorageClientForTests(null);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("storage helpers (S3 / R2)", () => {
  it("uploads with a hash-suffixed key to the configured bucket and returns a /storage URL", async () => {
    const result = await storagePut("/private-books/7/3/photo.jpg", Buffer.from("ciphertext"), "application/octet-stream");
    expect(result.key).toMatch(/^private-books\/7\/3\/photo_[0-9a-f]{8}\.jpg$/);
    expect(result.url).toBe(`/storage/${result.key}`);

    expect(send).toHaveBeenCalledTimes(1);
    const command = send.mock.calls[0][0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({ Bucket: "memorybook-test", Key: result.key, ContentType: "application/octet-stream" });
  });

  it("returns /storage URLs from storageGet and presigns GETs for storageGetSignedUrl", async () => {
    expect(await storageGet("/a/b.txt")).toEqual({ key: "a/b.txt", url: "/storage/a/b.txt" });
    const url = await storageGetSignedUrl("a/b.txt");
    expect(url).toBe("https://bucket.r2.example/a/b.txt?X-Amz-Signature=test");
    const [, command, options] = presign.mock.calls[0];
    expect(command.input).toEqual({ Bucket: "memorybook-test", Key: "a/b.txt" });
    expect(options?.expiresIn).toBeGreaterThan(0);
  });

  it("names missing settings without values", async () => {
    vi.stubEnv("S3_BUCKET", "");
    await expect(storagePut("x.txt", "data")).rejects.toThrow(/S3_BUCKET/);
  });

  it("validates storage keys", () => {
    expect(isSafeStorageKey("private-books/7/3/photo_abcd1234.jpg")).toBe(true);
    for (const bad of ["", "/etc/passwd", "a/../b", "..", "a/./b", "a//b", "a\\b", "a\u0000b"]) {
      expect(isSafeStorageKey(bad)).toBe(false);
    }
  });
});

describe("storage download route", () => {
  it("requires a signed-in session", async () => {
    vi.spyOn(sdk, "authenticateRequest").mockRejectedValue(new Error("no session"));
    const response = await fetch(`${baseUrl}/storage/private-books/1/photo.jpg`, { redirect: "manual" });
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(presign).not.toHaveBeenCalled();
  });

  it("redirects signed-in users to a presigned URL on /storage and the /manus-storage alias", async () => {
    vi.spyOn(sdk, "authenticateRequest").mockResolvedValue({ id: 1 } as never);
    vi.spyOn(storageAccess, "canRead").mockResolvedValue(true);
    for (const prefix of ["/storage", "/manus-storage"]) {
      const response = await fetch(`${baseUrl}${prefix}/private-books/1/photo.jpg`, { redirect: "manual" });
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe("https://bucket.r2.example/private-books/1/photo.jpg?X-Amz-Signature=test");
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("returns 404 when the signed-in user cannot open the book that owns the file", async () => {
    vi.spyOn(sdk, "authenticateRequest").mockResolvedValue({ id: 2, email: "other@example.com" } as never);
    const canRead = vi.spyOn(storageAccess, "canRead").mockResolvedValue(false);
    const response = await fetch(`${baseUrl}/storage/private-books/1/photo.jpg`, { redirect: "manual" });
    expect(response.status).toBe(404);
    expect(canRead).toHaveBeenCalledWith("private-books/1/photo.jpg", expect.objectContaining({ id: 2 }));
    expect(presign).not.toHaveBeenCalled();
  });

  it("rejects traversal and absolute keys before touching storage", async () => {
    const auth = vi.spyOn(sdk, "authenticateRequest").mockResolvedValue({ id: 1 } as never);
    for (const path of ["/storage/a/%2E%2E/b", "/storage/a/../b", "/storage//etc/passwd", "/manus-storage/%2e%2e/secret", "/storage/a%5Cb"]) {
      expect(await rawGet(path)).toBe(400);
    }
    expect(presign).not.toHaveBeenCalled();
    expect(auth).not.toHaveBeenCalled();
  });
});
