import { describe, expect, it } from "vitest";

import { validateEnv } from "./env.schema";

const valid = {
  CORS_ORIGIN: "http://localhost:3000",
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  REDIS_URL: "redis://localhost:6379",
  JWT_SECRET: "x".repeat(32),
};

describe("validateEnv", () => {
  it("applies defaults and falls back DIRECT_URL to DATABASE_URL", () => {
    const env = validateEnv(valid);
    expect(env.NODE_ENV).toBe("development");
    expect(env.PORT).toBe(4000);
    expect(env.LOG_PRETTY).toBe(false);
    expect(env.DIRECT_URL).toBe(valid.DATABASE_URL);
    expect(env.UPLOAD_MAX_MB).toBe(50);
    expect(env.IMPORT_BATCH_SIZE).toBe(5_000);
    expect(env.TOOL_ROW_LIMIT_DEFAULT).toBe(50);
    expect(env.TOOL_ROW_LIMIT_MAX).toBe(200);
    expect(env.TOOL_STATEMENT_TIMEOUT_MS).toBe(5_000);
  });

  it("coerces numeric and boolean-like strings", () => {
    const env = validateEnv({ ...valid, PORT: "5001", LOG_PRETTY: "true", COOKIE_SECURE: "true" });
    expect(env.PORT).toBe(5001);
    expect(env.LOG_PRETTY).toBe(true);
    expect(env.COOKIE_SECURE).toBe(true);
  });

  it("lists every problem when configuration is invalid", () => {
    expect(() => validateEnv({ ...valid, JWT_SECRET: "short", PORT: "0" })).toThrowError(
      /JWT_SECRET[\s\S]*PORT|PORT[\s\S]*JWT_SECRET/,
    );
  });

  it("accepts the default access-token lifetime and rejects a bare number", () => {
    expect(validateEnv(valid).JWT_ACCESS_TTL).toBe("15m");
    expect(() => validateEnv({ ...valid, JWT_ACCESS_TTL: "15" })).toThrow(/JWT_ACCESS_TTL/);
  });

  it("rejects a non-postgres DATABASE_URL", () => {
    expect(() => validateEnv({ ...valid, DATABASE_URL: "mysql://u:p@h/db" })).toThrow(
      /DATABASE_URL/,
    );
  });
});
