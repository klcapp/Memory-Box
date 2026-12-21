import type { Express, Request, Response } from "express";
import { isSafeStorageKey, localStorageDir, readLocalObject, storageGetSignedUrl } from "../storage";
import { eq } from "drizzle-orm";
import { bookAssets } from "../../drizzle/schema";
import { getBookAccess } from "../books";
import { getDb } from "../db";
import { sdk } from "./sdk";

/** A stored file may only be fetched by people who can open the book it belongs to. */
export const storageAccess = {
  async canRead(key: string, user: { id: number; email: string | null }) {
    const db = await getDb();
    if (!db) return false;
    const rows = await db.select({ bookId: bookAssets.bookId }).from(bookAssets).where(eq(bookAssets.storageKey, key)).limit(1);
    if (!rows[0]) return false;
    return Boolean(await getBookAccess(rows[0].bookId, user));
  },
};

// Stored files are encrypted ciphertext, but they are still only handed to
// signed-in users. `/manus-storage/*` stays as an alias so URLs saved before
// the move off Manus keep resolving.
export const STORAGE_PATHS = ["/storage/*", "/manus-storage/*"] as const;

export function registerStorageProxy(app: Express) {
  const handler = async (req: Request, res: Response) => {
    res.set("Cache-Control", "no-store");

    const key = (req.params as Record<string, string>)[0];
    if (!key || !isSafeStorageKey(key)) {
      res.status(400).send("Invalid storage key");
      return;
    }

    let user;
    try {
      user = await sdk.authenticateRequest(req);
    } catch {
      res.status(401).send("Sign in required");
      return;
    }

    if (!(await storageAccess.canRead(key, user).catch(() => false))) {
      res.status(404).send("Not found");
      return;
    }

    try {
      if (localStorageDir()) {
        res.set("Cache-Control", "private, no-store");
        res.type("application/octet-stream").send(await readLocalObject(key));
        return;
      }
      const url = await storageGetSignedUrl(key);
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", (err as Error).message);
      res.status(502).send("Storage proxy error");
    }
  };

  for (const path of STORAGE_PATHS) {
    app.get(path, handler);
  }
}
