import { describe, expect, it } from "vitest";

import type { ToolResult } from "@opsinsight/shared";

import { assembleKpis } from "./kpi-assembly";

function result(rows: Record<string, unknown>[]): ToolResult {
  return {
    columns: [],
    rows,
    meta: {
      period: null,
      storeScope: "all",
      rowCount: rows.length,
      truncated: false,
      durationMs: 1,
    },
  };
}

describe("assembleKpis", () => {
  it("builds headline totals and wow change from mocked tool results", () => {
    const kpis = assembleKpis({
      weekStart: "2025-12-22",
      currentWeekDaily: result([
        { bucket: "2025-12-22", netRevenue: 100, quantity: 10 },
        { bucket: "2025-12-23", netRevenue: 50, quantity: 5 },
      ]),
      previousWeekDaily: result([{ bucket: "2025-12-15", netRevenue: 100, quantity: 8 }]),
      topSellers: result([
        { productName: "Burger", category: "Mains", netRevenue: 80, quantity: 4 },
      ]),
      decliningProducts: result([
        {
          productName: "Soup",
          category: "Starters",
          pctChange: -20,
          currentRevenue: 40,
          comparisonRevenue: 50,
        },
      ]),
      categories: result([{ category: "Mains", netRevenue: 80, quantity: 4 }]),
      lowStock: result([
        {
          productName: "Fries",
          storeName: "Downtown",
          onHandQty: 2,
          reorderLevel: 10,
          snapshotDate: "2025-12-28",
        },
      ]),
    });

    expect(kpis.headline.netSales).toBe(150);
    expect(kpis.headline.previousNetSales).toBe(100);
    expect(kpis.headline.wowNetSalesChange).toBe(50);
    expect(kpis.headline.wowNetSalesPct).toBe(50);
    expect(kpis.topSellers[0]?.productName).toBe("Burger");
    expect(kpis.lowStock).toHaveLength(1);
    expect(kpis.weekEnd).toBe("2025-12-28");
  });
});
