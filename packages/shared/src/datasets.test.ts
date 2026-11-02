import { describe, expect, it } from "vitest";

import { datasetSummarySchema, updateDatasetRequestSchema } from "./datasets.js";

describe("dataset schemas", () => {
  it("rejects a summary that carries an unknown field", () => {
    const parsed = datasetSummarySchema.safeParse({
      id: "00000000-0000-4000-8000-000000000001",
      name: "Demo",
      source: "SEED",
      status: "READY",
      rowCounts: null,
      dateFrom: "2025-01-01",
      dateTo: "2025-12-31",
      createdAt: "2026-01-06T00:00:00.000Z",
      passwordHash: "nope",
    });
    expect(parsed.success).toBe(false);
  });

  it("requires a name or archive on update", () => {
    expect(updateDatasetRequestSchema.safeParse({}).success).toBe(false);
    expect(updateDatasetRequestSchema.safeParse({ archive: true }).success).toBe(true);
    expect(updateDatasetRequestSchema.safeParse({ name: "Lunch" }).success).toBe(true);
  });
});
