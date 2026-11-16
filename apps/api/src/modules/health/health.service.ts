import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";

import type { DependencyCheck, Liveness, Readiness } from "@opsinsight/shared";

import { PrismaService } from "../../prisma/prisma.service";
import { REDIS_CLIENT } from "../../redis/redis.constants";
import { APP_VERSION } from "../../version";

const CHECK_TIMEOUT_MS = 2_000;

/**
 * Liveness: the process is up. Readiness: the process can serve traffic (Postgres via Prisma
 * and Redis reachable). Redis uses the shared ioredis client from RedisModule.
 */
@Injectable()
export class HealthService {
  private readonly startedAt = Date.now();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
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
    const allUp = postgres.status === "up" && redis.status === "up";
    return {
      status: allUp ? "ready" : "degraded",
      checks: { postgres, redis },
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
      // lazyConnect leaves the client in "wait" until connect(). A ping before that
      // fails immediately because the offline queue is disabled.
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

/** Error messages from drivers can embed hosts or credentials; keep only the error class/code. */
function sanitize(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? `${error.name} (${code})` : error.name;
  }
  return "UnknownError";
}
