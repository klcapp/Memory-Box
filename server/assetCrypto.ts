import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { ENV } from "./_core/env";

// Private uploads are stored as: "MBK1" | 12-byte IV | 16-byte GCM tag | ciphertext,
// encrypted with AES-256-GCM under sha256(key material).
const MAGIC = Buffer.from("MBK1");
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

let warnedAboutFallback = false;

/**
 * Key material for private assets. ASSET_ENCRYPTION_KEY is preferred. The key
 * is derived exactly as before (sha256 of the material), so setting
 * ASSET_ENCRYPTION_KEY to a previous JWT_SECRET keeps older uploads readable.
 * JWT_SECRET is accepted as a fallback only outside production.
 */
function resolveKeyMaterial(): string {
  if (ENV.assetEncryptionKey) return ENV.assetEncryptionKey;
  if (ENV.isProduction) {
    throw new Error("ASSET_ENCRYPTION_KEY is not set; refusing to encrypt or decrypt private assets in production.");
  }
  if (ENV.cookieSecret) {
    if (!warnedAboutFallback) {
      console.warn("[AssetCrypto] ASSET_ENCRYPTION_KEY is not set; falling back to JWT_SECRET (development only).");
      warnedAboutFallback = true;
    }
    return ENV.cookieSecret;
  }
  throw new Error("ASSET_ENCRYPTION_KEY is not set (and no JWT_SECRET fallback is available).");
}

function deriveKey(keyMaterial?: string) {
  return createHash("sha256").update(keyMaterial ?? resolveKeyMaterial()).digest();
}

export function encryptPrivateAsset(bytes: Buffer, keyMaterial?: string) {
  const key = deriveKey(keyMaterial);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), encrypted]);
}

/** Reverses encryptPrivateAsset. Throws when the format or the key is wrong. */
export function decryptPrivateAsset(payload: Buffer, keyMaterial?: string) {
  if (payload.length < MAGIC.length + IV_LENGTH + TAG_LENGTH || !payload.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error("Not an MBK1 private asset.");
  }
  const key = deriveKey(keyMaterial);
  const iv = payload.subarray(MAGIC.length, MAGIC.length + IV_LENGTH);
  const tag = payload.subarray(MAGIC.length + IV_LENGTH, MAGIC.length + IV_LENGTH + TAG_LENGTH);
  const ciphertext = payload.subarray(MAGIC.length + IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
