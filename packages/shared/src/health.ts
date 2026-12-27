import { z } from "zod";

/**
 * Health payloads are the first contract shared between the API and the web app.
 * They prove the shared-package wiring end to end in Phase 0.
 */

export const dependencyStatusSchema = z.enum(["up", "down", "skipped"]);
export type DependencyStatus = z.infer<typeof dependencyStatusSchema>;

export const dependencyCheckSchema = z.object({
  status: dependencyStatusSchema,
  /** Round-trip time of the check in milliseconds; absent when skipped. */
  latencyMs: z.number().int().nonnegative().optional(),
  /** Sanitized reason when status is "down". Never includes connection strings. */
  reason: z.string().optional(),
});
export type DependencyCheck = z.infer<typeof dependencyCheckSchema>;

export const queueCountsCheckSchema = z.object({
  status: dependencyStatusSchema,
  waiting: z.number().int().nonnegative().optional(),
  active: z.number().int().nonnegative().optional(),
  failed: z.number().int().nonnegative().optional(),
  latencyMs: z.number().int().nonnegative().optional(),
  reason: z.string().optional(),
});
export type QueueCountsCheck = z.infer<typeof queueCountsCheckSchema>;

export const livenessSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("opsinsight-api"),
  version: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  timestamp: z.string(),
});
export type Liveness = z.infer<typeof livenessSchema>;

export const readinessSchema = z.object({
  status: z.enum(["ready", "degraded"]),
  checks: z.object({
    postgres: dependencyCheckSchema,
    redis: dependencyCheckSchema,
    /** Present when Redis is up; skipped when Redis is down. */
    reportsQueue: queueCountsCheckSchema.optional(),
  }),
  timestamp: z.string(),
});
export type Readiness = z.infer<typeof readinessSchema>;
