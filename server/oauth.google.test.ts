import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { SignJWT, exportJWK, generateKeyPair, jwtVerify, type JWTVerifyGetKey } from "jose";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { COOKIE_NAME, OAUTH_STATE_COOKIE, decodeOAuthState, encodeOAuthState } from "../shared/const";

vi.mock("./db", () => ({
  upsertUser: vi.fn(async () => undefined),
  getUserByOpenId: vi.fn(async () => undefined),
}));

import * as db from "./db";
import { registerOAuthRoutes } from "./_core/oauth";
import type { GoogleOidcDeps } from "./_core/googleAuth";

const CLIENT_ID = "test-client.apps.googleusercontent.com";
const APP_URL = "https://memorybook.test";
const NONCE = "nonce-123";

let privateKey: CryptoKey;
let jwks: JWTVerifyGetKey;
let server: Server;
let baseUrl: string;
let idTokenToReturn = "";
const tokenFetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
  new Response(JSON.stringify({ id_token: idTokenToReturn, access_token: "unused" }), { status: 200, headers: { "content-type": "application/json" } })
);

const deps: GoogleOidcDeps = {
  fetch: tokenFetch as unknown as typeof fetch,
  get jwks() {
    return jwks;
  },
  clientId: () => CLIENT_ID,
  clientSecret: () => "test-client-secret",
};

async function signIdToken(claims: Record<string, unknown>, options: { audience?: string; issuer?: string; expiresIn?: string } = {}) {
  return new SignJWT({ email: "parent@example.com", email_verified: true, name: "Pat Parent", nonce: NONCE, ...claims })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setSubject("1234567890")
    .setIssuer(options.issuer ?? "https://accounts.google.com")
    .setAudience(options.audience ?? CLIENT_ID)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "5m")
    .sign(privateKey);
}

function callback(state: string, cookieNonce: string | null) {
  const url = `${baseUrl}/api/oauth/callback?code=auth-code&state=${encodeURIComponent(state)}`;
  const headers: Record<string, string> = { "x-forwarded-proto": "https" };
  if (cookieNonce) headers.cookie = `${OAUTH_STATE_COOKIE}=${cookieNonce}`;
  return fetch(url, { redirect: "manual", headers });
}

const validState = () => encodeOAuthState({ redirectUri: `${APP_URL}/api/oauth/callback`, nonce: NONCE });

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey as CryptoKey;
  const publicJwk = await exportJWK(pair.publicKey);
  const { createLocalJWKSet } = await import("jose");
  jwks = createLocalJWKSet({ keys: [{ ...publicJwk, kid: "test-key", alg: "RS256", use: "sig" }] });

  const app = express();
  registerOAuthRoutes(app, deps);
  await new Promise<void>(resolve => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

beforeEach(() => {
  vi.stubEnv("JWT_SECRET", "test-session-secret");
  vi.stubEnv("PUBLIC_APP_URL", APP_URL);
  vi.mocked(db.upsertUser).mockClear();
  tokenFetch.mockClear();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/oauth/login", () => {
  it("sets the __Host- nonce cookie and redirects to Google with matching state", async () => {
    const response = await fetch(`${baseUrl}/api/oauth/login`, { redirect: "manual" });
    expect(response.status).toBe(302);

    const location = new URL(response.headers.get("location") ?? "");
    expect(location.origin + location.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(location.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(location.searchParams.get("scope")).toBe("openid email profile");
    expect(location.searchParams.get("response_type")).toBe("code");
    expect(location.searchParams.get("redirect_uri")).toBe(`${APP_URL}/api/oauth/callback`);

    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${OAUTH_STATE_COOKIE}=`);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/Secure/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    const cookieNonce = setCookie.split(";")[0].split("=")[1];
    const state = decodeOAuthState(location.searchParams.get("state") ?? "");
    expect(state.nonce).toBe(cookieNonce);
    expect(location.searchParams.get("nonce")).toBe(cookieNonce);
    expect(state.redirectUri).toBe(`${APP_URL}/api/oauth/callback`);
  });
});

describe("GET /api/oauth/callback", () => {
  it("verifies the Google id_token, upserts the user and sets the session cookie", async () => {
    idTokenToReturn = await signIdToken({});
    const response = await callback(validState(), NONCE);

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");

    // Code exchanged server-side with the client secret and configured redirect URI.
    expect(tokenFetch).toHaveBeenCalledTimes(1);
    const [tokenUrl, init] = tokenFetch.mock.calls[0];
    expect(String(tokenUrl)).toBe("https://oauth2.googleapis.com/token");
    const body = new URLSearchParams(String(init?.body));
    expect(body.get("code")).toBe("auth-code");
    expect(body.get("client_secret")).toBe("test-client-secret");
    expect(body.get("redirect_uri")).toBe(`${APP_URL}/api/oauth/callback`);
    expect(body.get("grant_type")).toBe("authorization_code");

    expect(db.upsertUser).toHaveBeenCalledWith(
      expect.objectContaining({ openId: "google:1234567890", email: "parent@example.com", name: "Pat Parent", loginMethod: "google" }),
      { emailVerified: true }
    );

    const cookies = response.headers.getSetCookie();
    const session = cookies.find(cookie => cookie.startsWith(`${COOKIE_NAME}=`)) ?? "";
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Lax/i);
    expect(session).toMatch(/Secure/i);
    const token = session.split(";")[0].slice(COOKIE_NAME.length + 1);
    const { payload } = await jwtVerify(token, new TextEncoder().encode("test-session-secret"), { algorithms: ["HS256"] });
    expect(payload.openId).toBe("google:1234567890");
    // The one-time state cookie is cleared.
    expect(cookies.some(cookie => cookie.startsWith(`${OAUTH_STATE_COOKIE}=;`))).toBe(true);
  });

  it("rejects a state whose nonce does not match the cookie with 403", async () => {
    idTokenToReturn = await signIdToken({});
    const wrongCookie = await callback(validState(), "some-other-nonce");
    expect(wrongCookie.status).toBe(403);
    const noCookie = await callback(validState(), null);
    expect(noCookie.status).toBe(403);
    const garbage = await callback("%%%not-base64", NONCE);
    expect(garbage.status).toBe(403);
    expect(tokenFetch).not.toHaveBeenCalled();
    expect(db.upsertUser).not.toHaveBeenCalled();
  });

  it("rejects an id_token issued for a different client (aud)", async () => {
    idTokenToReturn = await signIdToken({}, { audience: "someone-else.apps.googleusercontent.com" });
    const response = await callback(validState(), NONCE);
    expect(response.status).toBe(401);
    expect(response.headers.getSetCookie().some(cookie => cookie.startsWith(`${COOKIE_NAME}=`))).toBe(false);
    expect(db.upsertUser).not.toHaveBeenCalled();
  });

  it("rejects an unverified email", async () => {
    idTokenToReturn = await signIdToken({ email_verified: false });
    const response = await callback(validState(), NONCE);
    expect(response.status).toBe(401);
    expect(db.upsertUser).not.toHaveBeenCalled();
  });

  it("rejects a wrong issuer, an expired token, and an OIDC nonce mismatch", async () => {
    idTokenToReturn = await signIdToken({}, { issuer: "https://evil.example.com" });
    expect((await callback(validState(), NONCE)).status).toBe(401);

    idTokenToReturn = await new SignJWT({ email: "parent@example.com", email_verified: true, nonce: NONCE })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setSubject("1234567890")
      .setIssuer("https://accounts.google.com")
      .setAudience(CLIENT_ID)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(privateKey);
    expect((await callback(validState(), NONCE)).status).toBe(401);

    idTokenToReturn = await signIdToken({ nonce: "different" });
    expect((await callback(validState(), NONCE)).status).toBe(401);
    expect(db.upsertUser).not.toHaveBeenCalled();
  });

  it("returns 502 without leaking details when the code exchange fails", async () => {
    tokenFetch.mockImplementationOnce(async () => new Response("bad", { status: 400 }));
    const response = await callback(validState(), NONCE);
    expect(response.status).toBe(502);
    expect(db.upsertUser).not.toHaveBeenCalled();
  });

  it("sends the person back to the page that started sign-in", async () => {
    idTokenToReturn = await signIdToken({});
    const login = await fetch(`${baseUrl}/api/oauth/login?returnTo=${encodeURIComponent("/create/occasion?occasion=birthday")}`, { redirect: "manual" });
    const returnCookie = login.headers.getSetCookie().find(cookie => cookie.startsWith("__Host-mbk_return=")) ?? "";
    expect(returnCookie).toMatch(/HttpOnly/i);
    const returnValue = returnCookie.split(";")[0];
    const response = await fetch(`${baseUrl}/api/oauth/callback?code=auth-code&state=${encodeURIComponent(validState())}`, { redirect: "manual", headers: { "x-forwarded-proto": "https", cookie: `${OAUTH_STATE_COOKIE}=${NONCE}; ${returnValue}` } });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/create/occasion?occasion=birthday");
  });

  it("never sends the person to another site after sign-in", async () => {
    idTokenToReturn = await signIdToken({});
    for (const hostile of ["//evil.example/x", "https://evil.example", "/\\evil.example"]) {
      const response = await fetch(`${baseUrl}/api/oauth/callback?code=auth-code&state=${encodeURIComponent(validState())}`, { redirect: "manual", headers: { "x-forwarded-proto": "https", cookie: `${OAUTH_STATE_COOKIE}=${NONCE}; __Host-mbk_return=${encodeURIComponent(hostile)}` } });
      expect(response.headers.get("location")).toBe("/");
    }
  });
});
