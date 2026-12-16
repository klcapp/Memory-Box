import type { Express, Request, Response } from "express";
import { isSafeStorageKey, storageGetSignedUrl } from "../storage";
import { sdk } from "./sdk";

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

    try {
      await sdk.authenticateRequest(req);
    } catch {
      res.status(401).send("Sign in required");
      return;
    }

    try {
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
