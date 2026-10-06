import { describe, expect, it } from "vitest";

import { livenessSchema } from "@opsinsight/shared";

/**
 * Phase P0 smoke test: the web app resolves the shared package and its schemas at test time.
 * Component tests arrive with the web foundation phase (P7a).
 */
describe("shared package wiring", () => {
  it("validates a liveness payload with the shared schema", () => {
    const result = livenessSchema.safeParse({
      status: "ok",
      service: "opsinsight-api",
      version: "0.1.0",
      uptimeSeconds: 12,
      timestamp: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });
});
