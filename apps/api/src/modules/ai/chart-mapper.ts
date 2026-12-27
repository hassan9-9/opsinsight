import { Injectable } from "@nestjs/common";
import type { ChartSpec } from "@opsinsight/shared";

/**
 * Deterministic ChartSpec from a tool name and its arguments. No model involvement; the chart
 * renders the tool result rows referenced by callId in the stream/parts.
 */
@Injectable()
export class ChartMapper {
  map(toolName: string, args: Record<string, unknown>): ChartSpec | null {
    switch (toolName) {
      case "describeDataset":
        return null;
      case "salesSummary": {
        const groupBy = typeof args.groupBy === "string" ? args.groupBy : "day";
        if (groupBy === "store") {
          return {
            type: "bar",
            title: "Sales by store",
            xKey: "storeName",
            yKeys: ["netRevenue"],
            unit: "currency",
          };
        }
        return {
          type: "line",
          title: `Sales by ${groupBy}`,
          xKey: "bucket",
          yKeys: ["netRevenue"],
          unit: "currency",
        };
      }
      case "topSellers":
        return {
          type: "bar",
          title: "Top sellers",
          xKey: "productName",
          yKeys: ["netRevenue", "quantity"],
          unit: "currency",
        };
      case "revenueByCategory":
        return {
          type: "bar",
          title: "Revenue by category",
          xKey: "category",
          yKeys: ["netRevenue"],
          unit: "currency",
        };
      case "productTrend":
        return {
          type: "line",
          title: "Product trend",
          xKey: "bucket",
          yKeys: ["netRevenue", "quantity"],
          unit: "currency",
        };
      case "decliningProducts":
        return {
          type: "bar",
          title: "Declining products",
          xKey: "productName",
          yKeys: ["pctChange"],
          unit: "count",
        };
      case "lowStock":
        return {
          type: "bar",
          title: "Low stock",
          xKey: "productName",
          yKeys: ["onHandQty"],
          unit: "quantity",
        };
      default:
        return null;
    }
  }
}
