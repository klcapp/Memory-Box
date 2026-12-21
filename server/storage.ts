// Object storage helpers backed by any S3-compatible service (Cloudflare R2 in
// production) via the AWS SDK. Uploads go straight to the bucket; downloads are
// served through the authenticated /storage/{key} route (see storageProxy.ts),
// which redirects to a short-lived presigned GET URL.

import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ENV } from "./_core/env";

export const STORAGE_ROUTE_PREFIX = "/storage";
const SIGNED_URL_TTL_SECONDS = 300;

type StorageClient = Pick<S3Client, "send">;

let client: StorageClient | null = null;
let presign: typeof getSignedUrl = getSignedUrl;

/**
 * Local demo only: keep files in a folder on this computer instead of a
 * bucket. Ignored in production (assertProductionConfig refuses to start
 * with it set).
 */
export function localStorageDir(): string | null {
  const dir = process.env.LOCAL_STORAGE_DIR;
  if (!dir || process.env.NODE_ENV === "production") return null;
  return path.resolve(dir);
}

function localPath(key: string): string {
  const root = localStorageDir()!;
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return full;
}

/** Local demo only: the stored bytes for `key`. */
export async function readLocalObject(relKey: string): Promise<Buffer> {
  return readFile(localPath(normalizeKey(relKey)));
}

function getStorageConfig() {
  const missing = [
    ["S3_ENDPOINT", ENV.s3Endpoint],
    ["S3_BUCKET", ENV.s3Bucket],
    ["S3_ACCESS_KEY_ID", ENV.s3AccessKeyId],
    ["S3_SECRET_ACCESS_KEY", ENV.s3SecretAccessKey],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length > 0) {
    throw new Error(`Storage config missing: set ${missing.join(", ")}`);
  }
  return { bucket: ENV.s3Bucket };
}

function getClient(): StorageClient {
  if (!client) {
    getStorageConfig();
    client = new S3Client({
      endpoint: ENV.s3Endpoint,
      region: ENV.s3Region,
      // R2 (and most S3-compatible services) expect path-style addressing.
      forcePathStyle: true,
      credentials: {
        accessKeyId: ENV.s3AccessKeyId,
        secretAccessKey: ENV.s3SecretAccessKey,
      },
    });
  }
  return client;
}

/** Test hook: replace the S3 client and presigner (pass nulls to reset). */
export function setStorageClientForTests(
  testClient: StorageClient | null,
  testPresign: typeof getSignedUrl | null = null,
) {
  client = testClient;
  presign = testPresign ?? getSignedUrl;
}

function normalizeKey(relKey: string): string {
  return relKey.replace(/^\/+/, "");
}

/**
 * Whether a storage key is safe to look up: non-empty, relative (no leading
 * slash), no `..` path segments, backslashes or control characters.
 */
export function isSafeStorageKey(key: string): boolean {
  if (!key || key.length > 1024) return false;
  if (key.startsWith("/") || key.includes("\\")) return false;
  if (/[\u0000-\u001f\u007f]/.test(key)) return false;
  if (key.split("/").some(segment => segment === ".." || segment === "." || segment === "")) return false;
  return true;
}

function appendHashSuffix(relKey: string): string {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream",
): Promise<{ key: string; url: string }> {
  const key = appendHashSuffix(normalizeKey(relKey));
  if (localStorageDir()) {
    const file = localPath(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, typeof data === "string" ? Buffer.from(data) : data);
    return { key, url: `${STORAGE_ROUTE_PREFIX}/${key}` };
  }
  const { bucket } = getStorageConfig();

  await getClient().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: typeof data === "string" ? Buffer.from(data) : data,
      ContentType: contentType,
    }),
  );

  return { key, url: `${STORAGE_ROUTE_PREFIX}/${key}` };
}

export async function storageGet(relKey: string): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  return { key, url: `${STORAGE_ROUTE_PREFIX}/${key}` };
}

export async function storageGetSignedUrl(relKey: string): Promise<string> {
  const { bucket } = getStorageConfig();
  const key = normalizeKey(relKey);
  return presign(
    getClient() as S3Client,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: SIGNED_URL_TTL_SECONDS },
  );
}
