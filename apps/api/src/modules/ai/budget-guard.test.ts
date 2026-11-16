import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppException } from "../../common/errors/app.exception";
import { BudgetGuard, dailyKey } from "./budget-guard";

describe("dailyKey", () => {
  it("computes resetAt at the next UTC midnight", () => {
    const now = new Date("2026-11-07T15:30:00.000Z");
    const { key, resetAt, ttlSeconds } = dailyKey("user-1", now);
    expect(key).toBe("ai:daily:user-1:2026-11-07");
    expect(resetAt).toBe("2026-11-08T00:00:00.000Z");
    expect(ttlSeconds).toBe(8.5 * 60 * 60);
  });
});

describe("BudgetGuard", () => {
  const redis = {
    status: "ready",
    connect: vi.fn(),
    incr: vi.fn(),
    expire: vi.fn(),
  };
  const config = {
    get: vi.fn((key: string) => {
      const values: Record<string, number> = {
        AI_DAILY_REQUEST_CAP: 2,
        AI_MAX_TOOL_CALLS: 4,
        AI_MAX_OUTPUT_TOKENS: 800,
        AI_REQUEST_TIMEOUT_MS: 30_000,
      };
      return values[key];
    }),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    redis.status = "ready";
  });

  it("allows requests below the cap", async () => {
    redis.incr.mockResolvedValueOnce(1);
    redis.expire.mockResolvedValueOnce(1);
    const guard = new BudgetGuard(redis as never, config as never);
    await expect(guard.assertWithinDailyCap("u1")).resolves.toBeUndefined();
    expect(redis.expire).toHaveBeenCalled();
  });

  it("blocks when the cap is exceeded and includes resetAt", async () => {
    redis.incr.mockResolvedValueOnce(3);
    const guard = new BudgetGuard(redis as never, config as never);
    let caught: unknown;
    try {
      await guard.assertWithinDailyCap("u1");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(AppException);
    const details = (caught as AppException).details as { resetAt: string };
    expect(details.resetAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect((caught as AppException).code).toBe("AI_DAILY_CAP_EXCEEDED");
  });
});
