import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import type { ToolResult } from "@opsinsight/shared";

import { REDIS_CLIENT } from "./redis.constants";

const TTL_SECONDS = 10 * 60;

/**
 * Short-lived cache of describeDataset ToolResult payloads used to ground the system prompt.
 * Invalidated when ingest finishes or a dataset is deleted.
 */
@Injectable()
export class DescribeDatasetCache {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  key(datasetId: string): string {
    return `ai:describe:${datasetId}`;
  }

  async get(datasetId: string): Promise<ToolResult | null> {
    try {
      await this.ensureConnected();
      const raw = await this.redis.get(this.key(datasetId));
      if (!raw) return null;
      return JSON.parse(raw) as ToolResult;
    } catch {
      return null;
    }
  }

  async set(datasetId: string, value: ToolResult): Promise<void> {
    try {
      await this.ensureConnected();
      await this.redis.set(this.key(datasetId), JSON.stringify(value), "EX", TTL_SECONDS);
    } catch {
      // Cache is best-effort; a miss just re-runs describeDataset.
    }
  }

  async invalidate(datasetId: string): Promise<void> {
    try {
      await this.ensureConnected();
      await this.redis.del(this.key(datasetId));
    } catch {
      // Ignore disconnects during delete/ingest cleanup.
    }
  }

  private async ensureConnected(): Promise<void> {
    if (this.redis.status === "wait") {
      await this.redis.connect();
    }
  }
}
