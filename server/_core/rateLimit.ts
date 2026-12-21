import { lt, sql, and, eq } from "drizzle-orm";
import { rateLimitHits } from "../../drizzle/schema";
import { getDb } from "../db";

/**
 * Rate limits and per-owner locks.
 *
 * In production the counters live in MySQL (`rateLimitHits`), so limits hold
 * when the app runs on more than one server. In development and tests, or if
 * RATE_LIMIT_STORE=memory, they are kept in this process's memory.
 */

export function usesSharedStore() {
  return process.env.NODE_ENV === "production" && process.env.RATE_LIMIT_STORE !== "memory";
}

type Bucket = { count: number; resetAt: number };

export type RateLimiter = {
  /** Records a hit for `key`; returns false when the key is over its limit. */
  hit(key: string, now?: number): boolean;
  reset(): void;
};

/** Fixed-window counter in this process's memory. */
export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }): RateLimiter {
  const buckets = new Map<string, Bucket>();
  let lastSweep = 0;
  return {
    hit(key, now = Date.now()) {
      if (now - lastSweep > windowMs) {
        for (const [bucketKey, bucket] of Array.from(buckets)) if (bucket.resetAt <= now) buckets.delete(bucketKey);
        lastSweep = now;
      }
      const bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return true;
      }
      bucket.count += 1;
      return bucket.count <= limit;
    },
    reset() {
      buckets.clear();
    },
  };
}

type Database = NonNullable<Awaited<ReturnType<typeof getDb>>>;

const SWEEP_EVERY_MS = 10 * 60_000;
const KEEP_ROWS_MS = 24 * 60 * 60_000;
let lastDatabaseSweep = 0;

/**
 * Counts a hit in the shared MySQL table and returns whether the key is still
 * within its limit. The increment is a single atomic upsert, so two servers
 * hitting the same key can't both read a stale count.
 */
export async function hitSharedLimit(db: Database, key: string, limit: number, windowMs: number, now = Date.now()): Promise<boolean> {
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const bucketKey = key.slice(0, 191);
  await db.insert(rateLimitHits).values({ bucketKey, windowStart, hits: 1 }).onDuplicateKeyUpdate({ set: { hits: sql`${rateLimitHits.hits} + 1` } });
  const [row] = await db.select({ hits: rateLimitHits.hits }).from(rateLimitHits).where(and(eq(rateLimitHits.bucketKey, bucketKey), eq(rateLimitHits.windowStart, windowStart))).limit(1);
  if (now - lastDatabaseSweep > SWEEP_EVERY_MS) {
    lastDatabaseSweep = now;
    void db.delete(rateLimitHits).where(lt(rateLimitHits.windowStart, now - KEEP_ROWS_MS)).catch(error => console.warn("[RateLimit] sweep failed:", error instanceof Error ? error.message : error));
  }
  return (row?.hits ?? 1) <= limit;
}

/**
 * A named limit: shared across servers in production, in memory otherwise.
 * If the database can't be reached, it falls back to this server's memory
 * rather than blocking everyone or letting everything through.
 */
export function createLimit({ name, limit, windowMs }: { name: string; limit: number; windowMs: number }) {
  const local = createRateLimiter({ limit, windowMs });
  return {
    async hit(key: string): Promise<boolean> {
      if (usesSharedStore()) {
        try {
          const db = await getDb();
          if (db) return await hitSharedLimit(db, `${name}:${key}`, limit, windowMs);
        } catch (error) {
          console.warn("[RateLimit] shared store unavailable, using memory:", error instanceof Error ? error.message : error);
        }
      }
      return local.hit(key);
    },
    reset() {
      local.reset();
    },
  };
}

const ownerQueues = new Map<number, Promise<unknown>>();

/**
 * Runs `task` only after earlier tasks for the same owner on this server have
 * settled. Across servers, the AI quota is also guarded by a database row lock
 * (see runMeteredAi in routers/liv.ts).
 */
export function withOwnerLock<T>(ownerId: number, task: () => Promise<T>): Promise<T> {
  const previous = ownerQueues.get(ownerId) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(task);
  const settled = run.catch(() => undefined);
  ownerQueues.set(ownerId, settled);
  void settled.then(() => {
    if (ownerQueues.get(ownerId) === settled) ownerQueues.delete(ownerId);
  });
  return run;
}
