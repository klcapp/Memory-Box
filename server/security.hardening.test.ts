import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";
import { createRateLimiter, withOwnerLock } from "./_core/rateLimit";
import { GENERIC_SERVER_ERROR, formatServerError } from "./_core/trpc";
import { matchesImageSignature } from "./routers/books";

describe("rate limiter", () => {
  it("allows up to the limit per key and window, then resets", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000 });
    expect(limiter.hit("a", 0)).toBe(true);
    expect(limiter.hit("a", 10)).toBe(true);
    expect(limiter.hit("a", 20)).toBe(false);
    expect(limiter.hit("b", 20)).toBe(true);
    expect(limiter.hit("a", 1001)).toBe(true);
  });

  it("runs tasks for the same owner one after another", async () => {
    const order: string[] = [];
    const slow = withOwnerLock(1, async () => { order.push("first:start"); await new Promise(resolve => setTimeout(resolve, 20)); order.push("first:end"); });
    const fast = withOwnerLock(1, async () => { order.push("second"); });
    await Promise.all([slow, fast]);
    expect(order).toEqual(["first:start", "first:end", "second"]);
  });

  it("keeps running later tasks after one fails", async () => {
    await expect(withOwnerLock(2, async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    await expect(withOwnerLock(2, async () => "ok")).resolves.toBe("ok");
  });
});

describe("server error masking", () => {
  const shape = (message: string) => ({ message, code: -32603, data: { code: "INTERNAL_SERVER_ERROR", httpStatus: 500, stack: "at secret.ts:1" } });

  it("replaces wrapped internal errors with a fixed message in production", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const cause = new Error("Failed query: insert into users params: secret@example.com");
    const error = new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: cause.message, cause });
    const formatted = formatServerError(shape(cause.message), error, false);
    expect(formatted.message).toBe(GENERIC_SERVER_ERROR);
    expect(formatted.data).not.toHaveProperty("stack");
  });

  it("keeps messages the app wrote on purpose, and every message in development", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const friendly = new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Liv can't answer right now.", cause: new Error("provider detail") });
    expect(formatServerError(shape(friendly.message), friendly, false).message).toBe("Liv can't answer right now.");
    const cause = new Error("db detail");
    const wrapped = new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: cause.message, cause });
    expect(formatServerError(shape(cause.message), wrapped, true).message).toBe("db detail");
    const notFound = new TRPCError({ code: "NOT_FOUND", message: "This memory book was not found." });
    expect(formatServerError({ ...shape(notFound.message), data: { code: "NOT_FOUND" } }, notFound, false).message).toBe("This memory book was not found.");
  });
});

describe("image upload signatures", () => {
  it("accepts real JPEG, PNG and WebP headers", () => {
    expect(matchesImageSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]), "image/jpeg")).toBe(true);
    expect(matchesImageSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]), "image/png")).toBe(true);
    expect(matchesImageSignature(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")]), "image/webp")).toBe(true);
  });

  it("rejects files whose bytes don't match the declared type", () => {
    expect(matchesImageSignature(Buffer.from("<svg onload=alert(1)>"), "image/png")).toBe(false);
    expect(matchesImageSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]), "image/jpeg")).toBe(false);
    expect(matchesImageSignature(Buffer.from([0xff, 0xd8]), "image/jpeg")).toBe(false);
  });
});
