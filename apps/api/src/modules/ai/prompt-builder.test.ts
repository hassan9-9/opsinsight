import { describe, expect, it, vi } from "vitest";

import type { ToolResult } from "@opsinsight/shared";

import { formatScope, PromptBuilder } from "./prompt-builder";

const sampleDescription: ToolResult = {
  columns: [],
  rows: [
    {
      kind: "dataset",
      name: "Demo Restaurant Group",
      dateFrom: "2025-01-01",
      dateTo: "2025-12-31",
      products: 90,
      salesLines: 1000,
      inventorySnapshots: 100,
    },
    { kind: "store", storeName: "Downtown", storeExternalId: "DT" },
    { kind: "category", categoryName: "Burgers" },
  ],
  meta: {
    period: { from: "2025-01-01", to: "2025-12-31" },
    storeScope: "all",
    rowCount: 3,
    truncated: false,
    durationMs: 1,
  },
};

describe("formatScope", () => {
  it("includes dataset name, dates, stores, and categories", () => {
    const scope = formatScope(sampleDescription);
    expect(scope).toContain("Demo Restaurant Group");
    expect(scope).toContain("2025-01-01");
    expect(scope).toContain("2025-12-31");
    expect(scope).toContain("Downtown");
    expect(scope).toContain("Burgers");
  });
});

describe("PromptBuilder", () => {
  it("includes dataset scope and safety rules", async () => {
    const cache = { get: vi.fn().mockResolvedValue(sampleDescription), set: vi.fn() };
    const builder = new PromptBuilder(
      cache as never,
      { execute: vi.fn() } as never,
      { dataset: { findFirst: vi.fn() } } as never,
      {
        get: vi.fn((key: string) => (key.includes("LIMIT") ? 50 : 0)),
      } as never,
    );

    const prompt = await builder.buildSystemPrompt({
      datasetId: "00000000-0000-4000-8000-000000000001",
      userId: "u1",
      correlationId: "c1",
    });

    expect(prompt).toContain("Demo Restaurant Group");
    expect(prompt).toContain("Never invent numbers");
    expect(prompt).toContain("Refuse forecasting");
    expect(prompt).toContain('Never use wall-clock "today"');
    expect(prompt).toContain("Do not use markdown tables");
    expect(cache.get).toHaveBeenCalled();
  });
});
