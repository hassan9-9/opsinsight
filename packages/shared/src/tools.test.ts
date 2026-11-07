import { describe, expect, it } from "vitest";

import {
  decliningProductsArgsSchema,
  lowStockArgsSchema,
  productTrendArgsSchema,
  topSellersArgsSchema,
} from "./tools.js";

describe("tool argument schemas", () => {
  it("accepts a topSellers body with a preset and rejects a bare limit of zero", () => {
    expect(
      topSellersArgsSchema.safeParse({
        period: "last_month",
        limit: 10,
        metric: "netRevenue",
      }).success,
    ).toBe(true);
    expect(topSellersArgsSchema.safeParse({ period: "last_month", limit: 0 }).success).toBe(false);
  });

  it("requires exactly one of productId or productName for productTrend", () => {
    expect(
      productTrendArgsSchema.safeParse({
        productName: "House Burger",
        granularity: "week",
        period: { from: "2025-01-01", to: "2025-03-31" },
      }).success,
    ).toBe(true);
    expect(
      productTrendArgsSchema.safeParse({
        granularity: "week",
        period: "last_12_weeks",
      }).success,
    ).toBe(false);
  });

  it("requires threshold or reorderLevel for lowStock, but not both", () => {
    expect(lowStockArgsSchema.safeParse({ reorderLevel: true }).success).toBe(true);
    expect(lowStockArgsSchema.safeParse({ threshold: 5 }).success).toBe(true);
    expect(lowStockArgsSchema.safeParse({}).success).toBe(false);
    expect(lowStockArgsSchema.safeParse({ threshold: 5, reorderLevel: true }).success).toBe(false);
  });

  it("accepts decliningProducts with two periods", () => {
    expect(
      decliningProductsArgsSchema.safeParse({
        currentPeriod: "last_quarter",
        comparisonPeriod: { from: "2025-01-01", to: "2025-03-31" },
        minBaseline: 100,
        limit: 20,
      }).success,
    ).toBe(true);
  });
});
