import { z } from "zod";

/**
 * Single source of truth for environment configuration.
 * Parsed once at bootstrap (see config.module.ts). Anything not listed here is not configuration.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  LOG_PRETTY: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  CORS_ORIGIN: z.string().url(),

  DATABASE_URL: z.string().url().startsWith("postgres"),
  DIRECT_URL: z.string().url().startsWith("postgres").optional(),

  REDIS_URL: z.string().url().startsWith("redis"),

  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_ACCESS_TTL: z
    .string()
    .regex(/^\d+[smhd]$/, "JWT_ACCESS_TTL must look like 15m, 30s, 1h, or 7d")
    .default("15m"),
  REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  /** Express trust-proxy hop count. Local default 1; ECS sets 2 (Vercel edge, then ALB). */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),

  // CSV upload. 50 MB matches NFR-SEC-6. Batch size matches the seed insert batches.
  UPLOAD_MAX_MB: z.coerce.number().int().min(1).max(200).default(50),
  IMPORT_BATCH_SIZE: z.coerce.number().int().min(1).max(20_000).default(5_000),

  // Analytical tools. Row caps match NFR-SEC-4. Timeout is per sandbox query.
  TOOL_ROW_LIMIT_DEFAULT: z.coerce.number().int().min(1).max(500).default(50),
  TOOL_ROW_LIMIT_MAX: z.coerce.number().int().min(1).max(1_000).default(200),
  TOOL_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).max(60_000).default(5_000),

  // LLM / chat (P5). AI_API_KEY is optional in development/test; required in production.
  AI_PROVIDER: z.enum(["openai", "openai-compatible"]).default("openai"),
  AI_MODEL: z.string().min(1).default("gpt-4o-mini"),
  AI_API_KEY: z.string().min(1).optional(),
  AI_BASE_URL: z.string().url().optional(),
  AI_MAX_TOOL_CALLS: z.coerce.number().int().min(1).max(20).default(4),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(64).max(8_000).default(800),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(300_000).default(30_000),
  AI_DAILY_REQUEST_CAP: z.coerce.number().int().min(1).max(100_000).default(200),
  AI_INPUT_COST_PER_MTOK: z.coerce.number().min(0).default(0),
  AI_OUTPUT_COST_PER_MTOK: z.coerce.number().min(0).default(0),
  CHAT_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(1_000).default(20),

  // Reports / BullMQ (P6).
  REPORTS_QUEUE_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(2),
  REPORTS_JOB_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
  REPORTS_NARRATIVE_MAX_TOKENS: z.coerce.number().int().min(64).max(4_000).default(600),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validates raw process.env. Throws a readable error listing every problem so a misconfigured
 * deployment fails fast instead of half-working.
 */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`,
    );
    throw new Error(`Invalid environment configuration:\n${lines.join("\n")}`);
  }
  const env = {
    ...result.data,
    DIRECT_URL: result.data.DIRECT_URL ?? result.data.DATABASE_URL,
  };
  if (env.NODE_ENV === "production" && !env.AI_API_KEY) {
    throw new Error("Invalid environment configuration:\n  - AI_API_KEY: required in production");
  }
  return env;
}
