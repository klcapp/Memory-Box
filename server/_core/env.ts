// Server configuration, read from process.env on every access (getters) so
// tests can stub variables and so nothing is captured before dotenv loads.
const read = (name: string): string => (process.env[name] ?? "").trim();

export const ENV = {
  // Value stamped into session JWTs. Kept for compatibility with the existing
  // session payload shape; it is not a secret.
  get appId() {
    return read("VITE_APP_ID") || "memorybook-studio";
  },
  get cookieSecret() {
    return read("JWT_SECRET");
  },
  get databaseUrl() {
    return read("DATABASE_URL");
  },
  get ownerOpenId() {
    return read("OWNER_OPEN_ID");
  },
  get ownerEmail() {
    return read("OWNER_EMAIL").toLowerCase();
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },

  // Public origin of the app, e.g. https://memorybook.example.com (no trailing
  // slash). Used to build the OAuth redirect URI server-side.
  get publicAppUrl() {
    return read("PUBLIC_APP_URL").replace(/\/+$/, "");
  },

  // Google sign-in (OIDC)
  get googleClientId() {
    return read("GOOGLE_CLIENT_ID");
  },
  get googleClientSecret() {
    return read("GOOGLE_CLIENT_SECRET");
  },

  // OpenAI (chat completions)
  get openaiApiKey() {
    return read("OPENAI_API_KEY");
  },
  get openaiBaseUrl() {
    return (read("OPENAI_BASE_URL") || "https://api.openai.com").replace(/\/+$/, "");
  },

  // S3-compatible object storage (Cloudflare R2)
  get s3Endpoint() {
    return read("S3_ENDPOINT");
  },
  get s3Region() {
    return read("S3_REGION") || "auto";
  },
  get s3Bucket() {
    return read("S3_BUCKET");
  },
  get s3AccessKeyId() {
    return read("S3_ACCESS_KEY_ID");
  },
  get s3SecretAccessKey() {
    return read("S3_SECRET_ACCESS_KEY");
  },

  // Key material for private-asset encryption (sha256 of this value).
  get assetEncryptionKey() {
    return read("ASSET_ENCRYPTION_KEY");
  },

  get enableValidationRoutes() {
    return read("ENABLE_VALIDATION_ROUTES") === "true";
  },

  // Legacy Manus Forge settings. Only the unused Manus helpers
  // (heartbeat, imageGeneration, voiceTranscription, dataApi, map) read these.
  get forgeApiUrl() {
    return read("BUILT_IN_FORGE_API_URL");
  },
  get forgeApiKey() {
    return read("BUILT_IN_FORGE_API_KEY");
  },
};

// Variables the production server cannot run without.
export const REQUIRED_PRODUCTION_ENV = [
  "JWT_SECRET",
  "ASSET_ENCRYPTION_KEY",
  "DATABASE_URL",
  "PUBLIC_APP_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "S3_ENDPOINT",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "OPENAI_API_KEY",
] as const;

export function findMissingProductionEnv(
  env: NodeJS.ProcessEnv = process.env
): string[] {
  return REQUIRED_PRODUCTION_ENV.filter(name => !(env[name] ?? "").trim());
}

/**
 * In production, refuse to start when required configuration is missing.
 * The error names the missing variables only; values are never printed.
 */
export function assertProductionConfig(env: NodeJS.ProcessEnv = process.env) {
  if (env.NODE_ENV !== "production") return;
  for (const localOnly of ["DEMO_LOGIN", "LOCAL_STORAGE_DIR"]) {
    if (env[localOnly]) throw new Error(`${localOnly} is for local demos only and must not be set in production.`);
  }
  const missing = findMissingProductionEnv(env);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}. ` +
        "Set them in the hosting provider's variables settings (see DEPLOYMENT.md)."
    );
  }
  if (!(env.OWNER_EMAIL ?? "").trim() && !(env.OWNER_OPEN_ID ?? "").trim()) {
    console.warn(
      "[Config] Neither OWNER_EMAIL nor OWNER_OPEN_ID is set: no account will be made admin."
    );
  }
}
