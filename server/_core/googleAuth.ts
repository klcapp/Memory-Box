import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { ENV } from "./env";

// Google OpenID Connect endpoints (https://accounts.google.com/.well-known/openid-configuration).
export const GOOGLE_AUTHORIZATION_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
export const GOOGLE_JWKS_URI = "https://www.googleapis.com/oauth2/v3/certs";
export const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export type GoogleIdentity = {
  sub: string;
  email: string;
  emailVerified: true;
  name: string | null;
};

export type GoogleOidcDeps = {
  fetch: typeof fetch;
  jwks: JWTVerifyGetKey;
  clientId: () => string;
  clientSecret: () => string;
};

let remoteJwks: JWTVerifyGetKey | null = null;
const googleJwks: JWTVerifyGetKey = (...args) => {
  remoteJwks ??= createRemoteJWKSet(new URL(GOOGLE_JWKS_URI));
  return remoteJwks(...args);
};

export const defaultGoogleOidcDeps: GoogleOidcDeps = {
  fetch: (...args) => globalThis.fetch(...args),
  jwks: googleJwks,
  clientId: () => ENV.googleClientId,
  clientSecret: () => ENV.googleClientSecret,
};

export function buildGoogleAuthorizationUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
}) {
  const url = new URL(GOOGLE_AUTHORIZATION_ENDPOINT);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", input.state);
  url.searchParams.set("nonce", input.nonce);
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

/** Exchange an authorization code for Google's id_token (server-side, with the client secret). */
export async function exchangeGoogleCode(
  code: string,
  redirectUri: string,
  deps: GoogleOidcDeps = defaultGoogleOidcDeps
): Promise<string> {
  const response = await deps.fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({
      code,
      client_id: deps.clientId(),
      client_secret: deps.clientSecret(),
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });

  if (!response.ok) {
    // Do not log the body: it can echo request parameters.
    throw new Error(`Google token exchange failed (${response.status})`);
  }

  const data = (await response.json()) as { id_token?: unknown };
  if (typeof data.id_token !== "string" || !data.id_token) {
    throw new Error("Google token response did not include an id_token");
  }
  return data.id_token;
}

/**
 * Verify a Google id_token: signature (Google JWKS), iss, aud (our client id),
 * exp, the OIDC nonce we sent, and email_verified.
 */
export async function verifyGoogleIdToken(
  idToken: string,
  expectedNonce: string,
  deps: GoogleOidcDeps = defaultGoogleOidcDeps
): Promise<GoogleIdentity> {
  const clientId = deps.clientId();
  if (!clientId) throw new Error("GOOGLE_CLIENT_ID is not configured");

  const { payload } = await jwtVerify(idToken, deps.jwks, {
    issuer: GOOGLE_ISSUERS,
    audience: clientId,
    requiredClaims: ["sub", "exp", "iat"],
  });

  if (payload.nonce !== expectedNonce) {
    throw new Error("Google id_token nonce mismatch");
  }
  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Google id_token is missing sub");
  }
  const email = typeof payload.email === "string" ? payload.email : "";
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  if (!email || !emailVerified) {
    throw new Error("Google account email is not verified");
  }

  return {
    sub: payload.sub,
    email,
    emailVerified: true,
    name: typeof payload.name === "string" && payload.name ? payload.name : null,
  };
}
