import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";

import { AppException } from "../../common/errors/app.exception";
import { AppConfigService } from "../../config/config.service";
import { REDIS_CLIENT } from "../../redis/redis.constants";

/**
 * Per-user daily AI request cap stored in Redis. Key design: ai:daily:{userId}:{YYYY-MM-DD}
 * (UTC day). INCR then EXPIRE to end of that UTC day.
 */
@Injectable()
export class BudgetGuard {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: AppConfigService,
  ) {}

  async assertWithinDailyCap(userId: string): Promise<void> {
    const cap = this.config.get("AI_DAILY_REQUEST_CAP");
    const { key, resetAt, ttlSeconds } = dailyKey(userId, new Date());

    if (this.redis.status === "wait") {
      await this.redis.connect();
    }

    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, ttlSeconds);
    }
    if (count > cap) {
      throw AppException.aiDailyCapExceeded(resetAt);
    }
  }

  maxToolCalls(): number {
    return this.config.get("AI_MAX_TOOL_CALLS");
  }

  maxOutputTokens(): number {
    return this.config.get("AI_MAX_OUTPUT_TOKENS");
  }

  requestTimeoutMs(): number {
    return this.config.get("AI_REQUEST_TIMEOUT_MS");
  }
}

export function dailyKey(
  userId: string,
  now: Date,
): { key: string; day: string; resetAt: string; ttlSeconds: number } {
  const day = now.toISOString().slice(0, 10);
  const endOfDay = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  const ttlSeconds = Math.max(1, Math.ceil((endOfDay - now.getTime()) / 1000));
  return {
    key: `ai:daily:${userId}:${day}`,
    day,
    resetAt: new Date(endOfDay).toISOString(),
    ttlSeconds,
  };
}
