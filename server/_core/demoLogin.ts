import { COOKIE_NAME, SESSION_TTL_MS, safeReturnPath } from "@shared/const";
import type { Express, Request } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";

/**
 * Local demo sign-in, for trying the app on your own computer without Google
 * keys. It is on only when all of these hold:
 *  - NODE_ENV is not "production" (production refuses to start with DEMO_LOGIN set),
 *  - DEMO_LOGIN=1 is set,
 *  - the request comes from this computer (loopback address).
 * It signs in one fixed demo account.
 */
export const DEMO_OPEN_ID = "demo:local-parent";

export function demoLoginEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.NODE_ENV !== "production" && env.DEMO_LOGIN === "1";
}

export function isLoopback(req: Pick<Request, "socket">) {
  const address = req.socket.remoteAddress ?? "";
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

export function registerDemoLogin(app: Express) {
  if (!demoLoginEnabled()) return;
  console.warn("[DemoLogin] Local demo sign-in is ON. Never set DEMO_LOGIN outside your own computer.");

  // Google sign-in isn't configured locally, so "Sign in" lands here instead.
  app.get("/api/oauth/login", async (req, res) => {
    if (!isLoopback(req)) {
      res.status(404).send("Not found");
      return;
    }
    const returnTo = safeReturnPath(typeof req.query.returnTo === "string" ? req.query.returnTo : "/");
    try {
      await db.upsertUser({ openId: DEMO_OPEN_ID, name: "Demo Parent", email: "demo.parent@example.test", loginMethod: "demo", lastSignedIn: new Date() }, { emailVerified: false });
      const user = await db.getUserByOpenId(DEMO_OPEN_ID);
      const token = await sdk.createSessionToken(DEMO_OPEN_ID, { name: "Demo Parent", expiresInMs: SESSION_TTL_MS, sessionVersion: user?.sessionVersion ?? 0 });
      res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(req), maxAge: SESSION_TTL_MS });
      res.set("Cache-Control", "no-store");
      res.redirect(302, returnTo);
    } catch (error) {
      console.error("[DemoLogin] failed:", error instanceof Error ? error.message : error);
      res.status(500).send("Demo sign-in failed. Is the local database running?");
    }
  });
}
