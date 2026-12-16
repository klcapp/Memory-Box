import { describe, expect, it } from "vitest";
import { REQUIRED_PRODUCTION_ENV, assertProductionConfig, findMissingProductionEnv } from "./_core/env";

const fullEnv = Object.fromEntries(REQUIRED_PRODUCTION_ENV.map(name => [name, `value-for-${name}`]));

describe("production config check", () => {
  it("does nothing outside production", () => {
    expect(() => assertProductionConfig({ NODE_ENV: "development" })).not.toThrow();
  });

  it("passes when every required variable is set", () => {
    expect(() => assertProductionConfig({ NODE_ENV: "production", ...fullEnv })).not.toThrow();
  });

  it("names each missing variable without printing any value", () => {
    const env = { NODE_ENV: "production", ...fullEnv, ASSET_ENCRYPTION_KEY: "", OPENAI_API_KEY: "   " };
    delete (env as Record<string, string | undefined>).JWT_SECRET;
    expect(findMissingProductionEnv(env)).toEqual(["JWT_SECRET", "ASSET_ENCRYPTION_KEY", "OPENAI_API_KEY"]);
    let message = "";
    try {
      assertProductionConfig(env);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("JWT_SECRET, ASSET_ENCRYPTION_KEY, OPENAI_API_KEY");
    expect(message).not.toContain("value-for-");
  });

  it("requires the Google, S3 and OpenAI settings", () => {
    for (const name of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "PUBLIC_APP_URL", "S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "OPENAI_API_KEY", "DATABASE_URL"]) {
      expect(REQUIRED_PRODUCTION_ENV).toContain(name);
    }
  });
});
