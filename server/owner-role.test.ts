import { afterEach, describe, expect, it, vi } from "vitest";
import { isOwnerIdentity } from "./db";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("owner admin assignment", () => {
  it("grants admin to a verified email matching OWNER_EMAIL, case-insensitively", () => {
    vi.stubEnv("OWNER_EMAIL", "Owner@Example.com");
    vi.stubEnv("OWNER_OPEN_ID", "");
    expect(isOwnerIdentity("google:1", "owner@example.COM", true)).toBe(true);
  });

  it("does not grant admin for an unverified or different email", () => {
    vi.stubEnv("OWNER_EMAIL", "owner@example.com");
    vi.stubEnv("OWNER_OPEN_ID", "");
    expect(isOwnerIdentity("google:1", "owner@example.com", false)).toBe(false);
    expect(isOwnerIdentity("google:1", "someone@example.com", true)).toBe(false);
    expect(isOwnerIdentity("google:1", null, true)).toBe(false);
  });

  it("keeps OWNER_OPEN_ID working", () => {
    vi.stubEnv("OWNER_EMAIL", "");
    vi.stubEnv("OWNER_OPEN_ID", "google:42");
    expect(isOwnerIdentity("google:42", null, false)).toBe(true);
    expect(isOwnerIdentity("google:43", null, false)).toBe(false);
  });

  it("grants nothing when neither owner setting is configured", () => {
    vi.stubEnv("OWNER_EMAIL", "");
    vi.stubEnv("OWNER_OPEN_ID", "");
    expect(isOwnerIdentity("", "", true)).toBe(false);
  });
});
