import { COOKIE_NAME, SESSION_TTL_MS, OAUTH_STATE_COOKIE, decodeOAuthState, encodeOAuthState, safeReturnPath } from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import { randomUUID } from "node:crypto";
import type { CookieOptions, Express, Request, Response } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { ENV } from "./env";
import {
  buildGoogleAuthorizationUrl,
  defaultGoogleOidcDeps,
  exchangeGoogleCode,
  verifyGoogleIdToken,
  type GoogleOidcDeps,
} from "./googleAuth";
import { sdk } from "./sdk";

const OAUTH_STATE_MAX_AGE_MS = 10 * 60 * 1000;
/** Remembers which page started sign-in, so the callback can send the person back there. */
const OAUTH_RETURN_COOKIE = "__Host-mbk_return";

// `__Host-` cookies must be Secure, Path=/ and have no Domain. Browsers accept
// Secure cookies on http://localhost, so this also works in local development.
// SameSite=Lax is sent on Google's top-level redirect back to the callback.
const oauthStateCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
};

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

/** The OAuth redirect URI, built server-side from PUBLIC_APP_URL. */
export function getOAuthRedirectUri(req: Request): string {
  let base = ENV.publicAppUrl;
  if (!base && !ENV.isProduction) {
    // Local development convenience only.
    base = `${req.protocol}://${req.get("host")}`;
  }
  if (!base) {
    throw new Error("PUBLIC_APP_URL is not configured");
  }
  return `${base}/api/oauth/callback`;
}

export function registerOAuthRoutes(app: Express, google: GoogleOidcDeps = defaultGoogleOidcDeps) {
  // Start Google sign-in: mint a one-time nonce, bind it to this browser with
  // the __Host- state cookie, and redirect to Google's authorization endpoint.
  app.get("/api/oauth/login", (req: Request, res: Response) => {
    const clientId = google.clientId();
    if (!clientId) {
      console.error("[OAuth] GOOGLE_CLIENT_ID is not configured");
      res.status(500).json({ error: "Sign-in is not configured" });
      return;
    }

    let redirectUri: string;
    try {
      redirectUri = getOAuthRedirectUri(req);
    } catch (error) {
      console.error("[OAuth]", (error as Error).message);
      res.status(500).json({ error: "Sign-in is not configured" });
      return;
    }

    const nonce = randomUUID();
    const state = encodeOAuthState({ redirectUri, nonce });
    res.cookie(OAUTH_STATE_COOKIE, nonce, { ...oauthStateCookieOptions, maxAge: OAUTH_STATE_MAX_AGE_MS });
    res.cookie(OAUTH_RETURN_COOKIE, safeReturnPath(getQueryParam(req, "returnTo")), { ...oauthStateCookieOptions, maxAge: OAUTH_STATE_MAX_AGE_MS });
    res.set("Cache-Control", "no-store");
    res.redirect(302, buildGoogleAuthorizationUrl({ clientId, redirectUri, state, nonce }));
  });

  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");

    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }

    // CSRF guard: the nonce in `state` must match the one-time cookie that
    // /api/oauth/login set in the browser that began this login. An attacker
    // can forge `state`, but cannot plant this cookie in the victim's browser.
    const { nonce } = decodeOAuthState(state);
    const requestCookies = parseCookieHeader(req.headers.cookie ?? "");
    const expectedNonce = requestCookies[OAUTH_STATE_COOKIE];
    const returnTo = safeReturnPath(requestCookies[OAUTH_RETURN_COOKIE]);
    if (!nonce || nonce !== expectedNonce) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, oauthStateCookieOptions);
    res.clearCookie(OAUTH_RETURN_COOKIE, oauthStateCookieOptions);

    let identity: Awaited<ReturnType<typeof verifyGoogleIdToken>>;
    try {
      // Always use the server-configured redirect URI, never the one in `state`.
      const idToken = await exchangeGoogleCode(code, getOAuthRedirectUri(req), google);
      try {
        identity = await verifyGoogleIdToken(idToken, nonce, google);
      } catch (error) {
        console.warn("[OAuth] Rejected Google id_token:", (error as Error).message);
        res.status(401).json({ error: "Google sign-in was rejected" });
        return;
      }
    } catch (error) {
      console.error("[OAuth] Google token exchange failed:", (error as Error).message);
      res.status(502).json({ error: "OAuth callback failed" });
      return;
    }

    try {
      const openId = `google:${identity.sub}`;
      await db.upsertUser(
        {
          openId,
          name: identity.name,
          email: identity.email,
          loginMethod: "google",
          lastSignedIn: new Date(),
        },
        { emailVerified: identity.emailVerified }
      );

      const signedIn = await db.getUserByOpenId(openId);
      const sessionToken = await sdk.createSessionToken(openId, {
        name: identity.name || identity.email,
        expiresInMs: SESSION_TTL_MS,
        sessionVersion: signedIn?.sessionVersion ?? 0,
      });

      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: SESSION_TTL_MS });
      res.redirect(302, returnTo);
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}
