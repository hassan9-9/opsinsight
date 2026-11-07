import { describe, expect, it } from "vitest";

import {
  buildDecliningProductsSql,
  buildLowStockSql,
  buildRevenueByCategorySql,
  buildSalesSummarySql,
  buildTopSellersSql,
} from "./builders";
import { sqlParts } from "./query-runner";

const datasetId = "00000000-0000-4000-8000-000000000001";
const period = { from: "2025-11-01", to: "2025-11-30" };
const storeId = "11111111-1111-4111-8111-111111111111";

describe("SQL builders", () => {
  it("always binds datasetId and a LIMIT for topSellers", () => {
    const { text, values } = sqlParts(
      buildTopSellersSql({
        datasetId,
        period,
        metric: "netRevenue",
        limit: 11,
      }),
    );
    expect(text).toContain('sandbox."SalesLine"');
    expect(text).toContain('"datasetId"');
    expect(text).toMatch(/LIMIT/i);
    expect(values).toContain(datasetId);
    expect(values).toContain(period.from);
    expect(values).toContain(period.to);
    expect(values).toContain(11);
  });

  it("includes store filters when storeIds are provided", () => {
    const { text, values } = sqlParts(
      buildSalesSummarySql({
        datasetId,
        period,
        storeIds: [storeId],
        groupBy: "week",
        limit: 50,
      }),
    );
    expect(text).toContain('"storeId"');
    expect(text).toContain("date_trunc('week'");
    expect(values).toContain(storeId);
  });

  it("builds revenue by category with the period bounds", () => {
    const { text, values } = sqlParts(
      buildRevenueByCategorySql({
        datasetId,
        period: { from: "2025-04-01", to: "2025-06-30" },
        limit: 50,
      }),
    );
    expect(text).toContain('sandbox."Category"');
    expect(values).toEqual(expect.arrayContaining([datasetId, "2025-04-01", "2025-06-30", 50]));
  });

  it("builds declining products with both period windows and a baseline", () => {
    const { text, values } = sqlParts(
      buildDecliningProductsSql({
        datasetId,
        current: { from: "2025-10-01", to: "2025-12-31" },
        comparison: { from: "2025-07-01", to: "2025-09-30" },
        minBaseline: 100,
        limit: 20,
      }),
    );
    expect(text).toContain("comparison_period");
    expect(text).toContain("current_period");
    expect(values).toContain(100);
    expect(values).toContain(20);
  });

  it("builds lowStock against reorderLevel or an absolute threshold", () => {
    const reorder = sqlParts(
      buildLowStockSql({
        datasetId,
        asOfDate: "2025-12-29",
        mode: { kind: "reorderLevel" },
        limit: 50,
      }),
    );
    expect(reorder.text).toContain('"onHandQty" < inv."reorderLevel"');
    expect(reorder.values).toContain("2025-12-29");

    const threshold = sqlParts(
      buildLowStockSql({
        datasetId,
        asOfDate: "2025-12-29",
        mode: { kind: "threshold", value: 8 },
        limit: 50,
      }),
    );
    expect(threshold.values).toContain(8);
  });
});
