import type { Kpis, ToolResult } from "@opsinsight/shared";

import { previousWeekStart, weekEndFromMonday } from "./week-start";

/** Assembles the typed Kpis object from allowlisted tool results for one report week. */
export function assembleKpis(input: {
  weekStart: string;
  currentWeekDaily: ToolResult;
  previousWeekDaily: ToolResult;
  topSellers: ToolResult;
  decliningProducts: ToolResult;
  categories: ToolResult;
  lowStock: ToolResult;
}): Kpis {
  const weekEnd = weekEndFromMonday(input.weekStart);
  const prevStart = previousWeekStart(input.weekStart);
  const prevEnd = weekEndFromMonday(prevStart);

  const daily = input.currentWeekDaily.rows.map(toDailyRow);
  const previousDaily = input.previousWeekDaily.rows.map(toDailyRow);
  const netSales = sum(daily.map((row) => row.netRevenue));
  const quantity = sum(daily.map((row) => row.quantity));
  const previousNetSales = sum(previousDaily.map((row) => row.netRevenue));
  const wowNetSalesChange = netSales - previousNetSales;
  const wowNetSalesPct =
    previousNetSales === 0
      ? null
      : Number(((wowNetSalesChange / previousNetSales) * 100).toFixed(2));

  return {
    weekStart: input.weekStart,
    weekEnd,
    previousWeekStart: prevStart,
    previousWeekEnd: prevEnd,
    headline: {
      netSales: round2(netSales),
      quantity: round2(quantity),
      averageTicket: quantity === 0 ? null : round2(netSales / quantity),
      previousNetSales: round2(previousNetSales),
      wowNetSalesChange: round2(wowNetSalesChange),
      wowNetSalesPct,
    },
    daily,
    topSellers: input.topSellers.rows.map((row) => ({
      productName: asText(row.productName),
      category: asText(row.category) || undefined,
      netRevenue: asNumber(row.netRevenue),
      quantity: asNumber(row.quantity),
    })),
    decliningProducts: input.decliningProducts.rows.map((row) => ({
      productName: asText(row.productName),
      category: asText(row.category) || undefined,
      pctChange: asNumber(row.pctChange),
      currentRevenue: asNumber(row.currentRevenue),
      comparisonRevenue: asNumber(row.comparisonRevenue),
    })),
    categories: input.categories.rows.map((row) => ({
      category: asText(row.category),
      netRevenue: asNumber(row.netRevenue),
      quantity: asNumber(row.quantity),
    })),
    lowStock: input.lowStock.rows.map((row) => ({
      productName: asText(row.productName),
      storeName: asText(row.storeName),
      onHandQty: asNumber(row.onHandQty),
      reorderLevel: asNumber(row.reorderLevel),
      snapshotDate: asText(row.snapshotDate) || undefined,
    })),
  };
}

function toDailyRow(row: Record<string, unknown>): {
  bucket: string;
  netRevenue: number;
  quantity: number;
} {
  return {
    bucket: asText(row.bucket),
    netRevenue: asNumber(row.netRevenue),
    quantity: asNumber(row.quantity),
  };
}

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}
