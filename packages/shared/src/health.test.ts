import { describe, expect, it } from "vitest";

import { isApiSuccess } from "./api-envelope.js";
import { readinessSchema } from "./health.js";

describe("readinessSchema", () => {
  it("accepts a ready payload", () => {
    const parsed = readinessSchema.safeParse({
      status: "ready",
      checks: {
        postgres: { status: "up", latencyMs: 3 },
        redis: { status: "up", latencyMs: 1 },
      },
      timestamp: new Date().toISOString(),
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects an unknown dependency status", () => {
    const parsed = readinessSchema.safeParse({
      status: "ready",
      checks: {
        postgres: { status: "weird" },
        redis: { status: "up" },
      },
      timestamp: new Date().toISOString(),
    });
    expect(parsed.success).toBe(false);
  });
});

describe("isApiSuccess", () => {
  it("narrows the envelope", () => {
    expect(isApiSuccess({ success: true, data: 1 })).toBe(true);
    expect(
      isApiSuccess({
        success: false,
        error: { code: "X", message: "x", correlationId: "c" },
      }),
    ).toBe(false);
  });
});
