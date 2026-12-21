/**
 * Small in-memory guards for a single server instance (Railway runs one by
 * default). If the app is ever scaled to several instances, move these to a
 * shared store such as Redis.
 */

type Bucket = { count: number; resetAt: number };

export type RateLimiter = {
  /** Records a hit for `key`; returns false when the key is over its limit. */
  hit(key: string, now?: number): boolean;
  reset(): void;
};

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

const ownerQueues = new Map<number, Promise<unknown>>();

/**
 * Runs `task` only after earlier tasks for the same owner have settled, so a
 * quota check and the usage it records cannot interleave with a parallel
 * request from the same account.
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
