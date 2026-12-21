import { beforeEach, describe, expect, it, vi } from "vitest";
import { safeReturnPath } from "../shared/const";

const users = vi.hoisted(() => ({ current: { id: 3, openId: "google:abc", sessionVersion: 0 } as Record<string, unknown> }));
vi.mock("./db", () => ({
  getUserByOpenId: vi.fn(async () => users.current),
  upsertUser: vi.fn(async () => undefined),
  getDb: vi.fn(async () => null),
}));

import { sdk } from "./_core/sdk";
import { hitSharedLimit } from "./_core/rateLimit";
import { COOKIE_NAME } from "../shared/const";

function requestWith(token: string) {
  return { headers: { cookie: `${COOKIE_NAME}=${token}` } } as never;
}

describe("sign out everywhere", () => {
  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", "test-session-secret");
    users.current = { id: 3, openId: "google:abc", sessionVersion: 0 };
  });

  it("accepts a session issued at the account's current version", async () => {
    const token = await sdk.createSessionToken("google:abc", { name: "Pat", sessionVersion: 0 });
    await expect(sdk.authenticateRequest(requestWith(token))).resolves.toMatchObject({ id: 3 });
  });

  it("rejects sessions issued before the account signed out everywhere", async () => {
    const token = await sdk.createSessionToken("google:abc", { name: "Pat", sessionVersion: 0 });
    users.current = { ...users.current, sessionVersion: 1 };
    await expect(sdk.authenticateRequest(requestWith(token))).rejects.toThrow("Session was signed out");
    const fresh = await sdk.createSessionToken("google:abc", { name: "Pat", sessionVersion: 1 });
    await expect(sdk.authenticateRequest(requestWith(fresh))).resolves.toMatchObject({ id: 3 });
  });
});

describe("return path after sign-in", () => {
  it("keeps paths on this site", () => {
    expect(safeReturnPath("/my-books")).toBe("/my-books");
    expect(safeReturnPath("/create/occasion?occasion=new%20sibling")).toBe("/create/occasion?occasion=new%20sibling");
  });

  it("refuses other sites, odd characters and sign-in routes", () => {
    for (const value of ["https://evil.example", "//evil.example", "/\\evil.example", "/ok\\..\\x", "/a\nb", "evil", "/api/oauth/login", undefined, 42, "/" + "a".repeat(600)]) {
      expect(safeReturnPath(value)).toBe("/");
    }
  });
});

describe("shared rate-limit store", () => {
  function fakeDb() {
    const rows = new Map<string, number>();
    let pending: { key: string } | null = null;
    return {
      rows,
      insert: () => ({ values: (row: { bucketKey: string; windowStart: number }) => { pending = { key: `${row.bucketKey}@${row.windowStart}` }; return { onDuplicateKeyUpdate: async () => { rows.set(pending!.key, (rows.get(pending!.key) ?? 0) + 1); } }; } }),
      select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ hits: rows.get(pending!.key) ?? 0 }] }) }) }),
      delete: () => ({ where: async () => undefined }),
    };
  }

  it("counts hits per key and window, as every server sees them", async () => {
    const db = fakeDb();
    const now = 1_000_000;
    expect(await hitSharedLimit(db as never, "ai:user:1", 2, 60_000, now)).toBe(true);
    expect(await hitSharedLimit(db as never, "ai:user:1", 2, 60_000, now + 1)).toBe(true);
    expect(await hitSharedLimit(db as never, "ai:user:1", 2, 60_000, now + 2)).toBe(false);
    expect(await hitSharedLimit(db as never, "ai:user:2", 2, 60_000, now + 2)).toBe(true);
    expect(await hitSharedLimit(db as never, "ai:user:1", 2, 60_000, now + 60_000)).toBe(true);
  });
});

describe("local demo switches", () => {
  it("demo sign-in is off in production and unless DEMO_LOGIN=1", async () => {
    const { demoLoginEnabled, isLoopback } = await import("./_core/demoLogin");
    expect(demoLoginEnabled({ NODE_ENV: "production", DEMO_LOGIN: "1" })).toBe(false);
    expect(demoLoginEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(demoLoginEnabled({ NODE_ENV: "development", DEMO_LOGIN: "1" })).toBe(true);
    expect(isLoopback({ socket: { remoteAddress: "127.0.0.1" } } as never)).toBe(true);
    expect(isLoopback({ socket: { remoteAddress: "10.0.0.8" } } as never)).toBe(false);
  });

  it("production refuses to start with demo settings", async () => {
    const { assertProductionConfig } = await import("./_core/env");
    expect(() => assertProductionConfig({ NODE_ENV: "production", DEMO_LOGIN: "1" })).toThrow("local demos only");
    expect(() => assertProductionConfig({ NODE_ENV: "production", LOCAL_STORAGE_DIR: "/tmp/x" })).toThrow("local demos only");
  });
});
