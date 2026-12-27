import { InjectQueue } from "@nestjs/bullmq";
import { Inject, Injectable, Optional } from "@nestjs/common";
import type { Redis } from "ioredis";
import { Queue } from "bullmq";

import type { DependencyCheck, Liveness, QueueCountsCheck, Readiness } from "@opsinsight/shared";

import { PrismaService } from "../../prisma/prisma.service";
import { REDIS_CLIENT } from "../../redis/redis.constants";
import { APP_VERSION } from "../../version";
import { REPORTS_QUEUE } from "../reports/reports.constants";

const CHECK_TIMEOUT_MS = 2_000;

/**
 * Liveness: the process is up. Readiness: Postgres, Redis, and (when Redis is up) reports
 * queue counts. Redis uses the shared ioredis client from RedisModule.
 */
@Injectable()
export class HealthService {
  private readonly startedAt = Date.now();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Optional() @InjectQueue(REPORTS_QUEUE) private readonly reportsQueue?: Queue,
  ) {}

  liveness(): Liveness {
    return {
      status: "ok",
      service: "opsinsight-api",
      version: APP_VERSION,
      uptimeSeconds: Math.round((Date.now() - this.startedAt) / 1000),
      timestamp: new Date().toISOString(),
    };
  }

  async readiness(): Promise<Readiness> {
    const [postgres, redis] = await Promise.all([this.checkPostgres(), this.checkRedis()]);
    const reportsQueue =
      redis.status === "up" ? await this.checkReportsQueue() : { status: "skipped" as const };

    const allUp =
      postgres.status === "up" &&
      redis.status === "up" &&
      (reportsQueue.status === "up" || reportsQueue.status === "skipped");

    return {
      status: allUp ? "ready" : "degraded",
      checks: { postgres, redis, reportsQueue },
      timestamp: new Date().toISOString(),
    };
  }

  private async checkPostgres(): Promise<DependencyCheck> {
    const started = Date.now();
    try {
      await withTimeout(this.prisma.$queryRaw`SELECT 1`, CHECK_TIMEOUT_MS);
      return { status: "up", latencyMs: Date.now() - started };
    } catch (error) {
      return { status: "down", latencyMs: Date.now() - started, reason: sanitize(error) };
    }
  }

  private async checkRedis(): Promise<DependencyCheck> {
    const started = Date.now();
    try {
      if (this.redis.status === "wait") {
        await withTimeout(this.redis.connect(), CHECK_TIMEOUT_MS);
      }
      const pong: string = await withTimeout(this.redis.ping(), CHECK_TIMEOUT_MS);
      if (pong !== "PONG") {
        throw new Error(`Unexpected PING reply: ${pong}`);
      }
      return { status: "up", latencyMs: Date.now() - started };
    } catch (error) {
      return { status: "down", latencyMs: Date.now() - started, reason: sanitize(error) };
    }
  }

  private async checkReportsQueue(): Promise<QueueCountsCheck> {
    const started = Date.now();
    if (!this.reportsQueue) {
      return { status: "skipped", reason: "QueueNotRegistered" };
    }
    try {
      const counts = await withTimeout(
        this.reportsQueue.getJobCounts("waiting", "active", "failed"),
        CHECK_TIMEOUT_MS,
      );
      return {
        status: "up",
        waiting: counts.waiting ?? 0,
        active: counts.active ?? 0,
        failed: counts.failed ?? 0,
        latencyMs: Date.now() - started,
      };
    } catch (error) {
      return { status: "down", latencyMs: Date.now() - started, reason: sanitize(error) };
    }
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out after ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function sanitize(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? `${error.name} (${code})` : error.name;
  }
  return "UnknownError";
}
