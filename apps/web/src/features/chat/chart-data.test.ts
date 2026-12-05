import type { MessagePart } from "@opsinsight/shared";
import { describe, expect, it } from "vitest";

import { chartDataFromParts } from "./chart-data";

const toolResult: Extract<MessagePart, { type: "tool_result" }> = {
  type: "tool_result",
  callId: "call_1",
  toolName: "topSellers",
  status: "OK",
  result: {
    columns: [
      { key: "productName", label: "Product", type: "string" },
      { key: "netRevenue", label: "Revenue", type: "number" },
    ],
    rows: [
      { productName: "Burger", netRevenue: 100 },
      { productName: "Fries", netRevenue: 40 },
    ],
    meta: {
      period: { from: "2024-01-01", to: "2024-01-31" },
      storeScope: "all",
      rowCount: 2,
      truncated: false,
      durationMs: 5,
    },
  },
};

const chart: Extract<MessagePart, { type: "chart" }> = {
  type: "chart",
  callId: "call_1",
  spec: {
    type: "bar",
    title: "Top",
    xKey: "productName",
    yKeys: ["netRevenue"],
    unit: "currency",
  },
};

describe("chartDataFromParts", () => {
  it("joins chart to tool_result by callId", () => {
    const joined = chartDataFromParts("call_1", [toolResult, chart]);
    expect(joined?.rows).toEqual([
      { productName: "Burger", netRevenue: 100 },
      { productName: "Fries", netRevenue: 40 },
    ]);
    expect(joined?.spec.type).toBe("bar");
  });

  it("returns null when the matching tool_result is missing", () => {
    expect(chartDataFromParts("call_1", [chart])).toBeNull();
    expect(
      chartDataFromParts("call_1", [{ ...toolResult, status: "ERROR", result: undefined }, chart]),
    ).toBeNull();
  });
});
