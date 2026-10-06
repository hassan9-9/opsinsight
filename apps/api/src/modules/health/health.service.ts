import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Redis } from "ioredis";
import { Pool } from "pg";

import type { DependencyCheck, Liveness, Readiness } from "@opsinsight/shared";

import { AppConfigService } from "../../config/config.service";
import { APP_VERSION } from "../../version";

const CHECK_TIMEOUT_MS = 2_000;

/**
 * Liveness: the process is up. Readiness: the process can serve traffic (Postgres and Redis
 * reachable). Phase P0 checks Postgres with a tiny dedicated `pg` pool; Phase P1 replaces that
 * with Prisma. Redis stays on ioredis, which BullMQ also uses.
 */
@Injectable()
export class HealthService implements OnModuleDestroy {
  private readonly startedAt = Date.now();
  private pgPool: Pool | undefined;
  private redis: Redis | undefined;

  constructor(private readonly config: AppConfigService) {}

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

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.pgPool?.end(), this.redis?.quit()]);
  }

  private async checkPostgres(): Promise<DependencyCheck> {
    const started = Date.now();
    try {
      const pool = this.getPgPool();
      await withTimeout(pool.query("SELECT 1"), CHECK_TIMEOUT_MS);
      return { status: "up", latencyMs: Date.now() - started };
    } catch (error) {
      return { status: "down", latencyMs: Date.now() - started, reason: sanitize(error) };
    }
  }

  private async checkRedis(): Promise<DependencyCheck> {
    const started = Date.now();
    try {
      const client = this.getRedis();
      const pong: string = await withTimeout(client.ping(), CHECK_TIMEOUT_MS);
      if (pong !== "PONG") {
        throw new Error(`Unexpected PING reply: ${pong}`);
      }
      return { status: "up", latencyMs: Date.now() - started };
    } catch (error) {
      return { status: "down", latencyMs: Date.now() - started, reason: sanitize(error) };
    }
  }

  private getPgPool(): Pool {
    this.pgPool ??= new Pool({
      connectionString: this.config.get("DATABASE_URL"),
      max: 1,
      connectionTimeoutMillis: CHECK_TIMEOUT_MS,
    });
    return this.pgPool;
  }

  private getRedis(): Redis {
    this.redis ??= new Redis(this.config.get("REDIS_URL"), {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: CHECK_TIMEOUT_MS,
      // Health checks must not spam reconnect attempts while infrastructure is down.
      retryStrategy: () => null,
    });
    return this.redis;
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
