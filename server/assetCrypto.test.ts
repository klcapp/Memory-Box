import { createHash, createCipheriv, randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decryptPrivateAsset, encryptPrivateAsset } from "./assetCrypto";

const source = Buffer.from("private-child-image-bytes");

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("private asset encryption key", () => {
  it("throws in production when ASSET_ENCRYPTION_KEY is unset, even if JWT_SECRET is set", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ASSET_ENCRYPTION_KEY", "");
    vi.stubEnv("JWT_SECRET", "some-session-secret");
    expect(() => encryptPrivateAsset(source)).toThrow(/ASSET_ENCRYPTION_KEY/);
  });

  it("throws outside production when neither key is set (no hardcoded fallback)", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ASSET_ENCRYPTION_KEY", "");
    vi.stubEnv("JWT_SECRET", "");
    expect(() => encryptPrivateAsset(source)).toThrow(/ASSET_ENCRYPTION_KEY/);
  });

  it("falls back to JWT_SECRET outside production, compatible with ASSET_ENCRYPTION_KEY set to that value", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ASSET_ENCRYPTION_KEY", "");
    vi.stubEnv("JWT_SECRET", "old-jwt-secret");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const encrypted = encryptPrivateAsset(source);
    warn.mockRestore();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ASSET_ENCRYPTION_KEY", "old-jwt-secret");
    expect(decryptPrivateAsset(encrypted).equals(source)).toBe(true);
  });

  it("round-trips with the same key and keeps the MBK1 format", () => {
    vi.stubEnv("ASSET_ENCRYPTION_KEY", "key-one");
    const encrypted = encryptPrivateAsset(source);
    expect(encrypted.subarray(0, 4).toString()).toBe("MBK1");
    expect(decryptPrivateAsset(encrypted).equals(source)).toBe(true);
  });

  it("rejects decryption under a different key (GCM auth tag)", () => {
    const encrypted = encryptPrivateAsset(source, "key-one");
    expect(() => decryptPrivateAsset(encrypted, "key-two")).toThrow();
  });

  it("decrypts assets written by the previous implementation (sha256(JWT_SECRET))", () => {
    // Re-create the old encryptPrivateAsset output byte layout.
    const oldKey = createHash("sha256").update("legacy-manus-jwt-secret").digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", oldKey, iv);
    const body = Buffer.concat([cipher.update(source), cipher.final()]);
    const legacy = Buffer.concat([Buffer.from("MBK1"), iv, cipher.getAuthTag(), body]);
    vi.stubEnv("ASSET_ENCRYPTION_KEY", "legacy-manus-jwt-secret");
    expect(decryptPrivateAsset(legacy).equals(source)).toBe(true);
  });
});
