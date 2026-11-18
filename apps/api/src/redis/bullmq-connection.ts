import type { ConnectionOptions } from "bullmq";

/**
 * BullMQ requires its own connection (maxRetriesPerRequest: null). Do not reuse the shared
 * ioredis client that disables the offline queue for health/budget checks.
 */
export function bullmqConnectionFromUrl(redisUrl: string): ConnectionOptions {
  const url = new URL(redisUrl);
  const db =
    url.pathname && url.pathname !== "/" ? Number(url.pathname.replace(/^\//, "")) : undefined;

  return {
    host: url.hostname || "127.0.0.1",
    port: url.port ? Number(url.port) : 6379,
    username: url.username || undefined,
    password: url.password || undefined,
    db: Number.isFinite(db) ? db : undefined,
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  };
}
