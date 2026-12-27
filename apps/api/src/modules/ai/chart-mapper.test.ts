import { describe, expect, it } from "vitest";

import { ChartMapper } from "./chart-mapper";

describe("ChartMapper", () => {
  const mapper = new ChartMapper();

  it("maps salesSummary by day to line", () => {
    expect(mapper.map("salesSummary", { groupBy: "day" })).toMatchObject({
      type: "line",
      xKey: "bucket",
      yKeys: ["netRevenue"],
    });
  });

  it("maps salesSummary by store to bar", () => {
    expect(mapper.map("salesSummary", { groupBy: "store" })).toMatchObject({
      type: "bar",
      xKey: "storeName",
    });
  });

  it("maps topSellers to bar", () => {
    expect(mapper.map("topSellers", {})?.type).toBe("bar");
  });

  it("maps revenueByCategory to bar", () => {
    expect(mapper.map("revenueByCategory", {})?.type).toBe("bar");
  });

  it("maps productTrend to line", () => {
    expect(mapper.map("productTrend", {})?.type).toBe("line");
  });

  it("maps decliningProducts to bar", () => {
    expect(mapper.map("decliningProducts", {})?.type).toBe("bar");
  });

  it("maps lowStock to bar", () => {
    expect(mapper.map("lowStock", {})?.type).toBe("bar");
  });

  it("maps describeDataset to none", () => {
    expect(mapper.map("describeDataset", {})).toBeNull();
  });
});
