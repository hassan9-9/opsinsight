import { Injectable } from "@nestjs/common";
import {
  decliningProductsArgsSchema,
  type DecliningProductsArgs,
  type ToolResult,
} from "@opsinsight/shared";

import { resolvePeriod } from "../period";
import { cellNumber, cellString, clampLimit, shapeToolResult } from "../result";
import { buildDecliningProductsSql } from "../sql/builders";
import { QueryRunner } from "../sql/query-runner";
import type { AnalyticalTool, ToolContext } from "../tool.types";

@Injectable()
export class DecliningProductsTool implements AnalyticalTool<DecliningProductsArgs> {
  readonly name = "decliningProducts";
  readonly description =
    "Products whose net revenue fell from comparisonPeriod to currentPeriod, with a minimum comparison baseline.";
  readonly argsSchema = decliningProductsArgsSchema;

  constructor(private readonly runner: QueryRunner) {}

  async execute(args: DecliningProductsArgs, ctx: ToolContext): Promise<ToolResult> {
    const current = resolvePeriod(args.currentPeriod, ctx);
    const comparison = resolvePeriod(args.comparisonPeriod, ctx);
    const fetchLimit = clampLimit(args.limit, {
      defaultLimit: ctx.rowLimitDefault,
      maxLimit: ctx.rowLimitMax,
    });
    const sql = buildDecliningProductsSql({
      datasetId: ctx.datasetId,
      current,
      comparison,
      minBaseline: args.minBaseline,
      limit: fetchLimit + 1,
    });
    const { rows, durationMs } = await this.runner.query<Record<string, unknown>>(sql);

    return shapeToolResult({
      columns: [
        { key: "productId", label: "Product id", type: "string" },
        { key: "productExternalId", label: "SKU", type: "string" },
        { key: "productName", label: "Product", type: "string" },
        { key: "category", label: "Category", type: "string" },
        { key: "comparisonRevenue", label: "Comparison revenue", type: "number" },
        { key: "currentRevenue", label: "Current revenue", type: "number" },
        { key: "revenueChange", label: "Revenue change", type: "number" },
        { key: "pctChange", label: "Percent change", type: "number" },
      ],
      rows: rows.map((row) => ({
        productId: cellString(row.productId),
        productExternalId: cellString(row.productExternalId),
        productName: cellString(row.productName),
        category: cellString(row.category),
        comparisonRevenue: cellNumber(row.comparisonRevenue),
        currentRevenue: cellNumber(row.currentRevenue),
        revenueChange: cellNumber(row.revenueChange),
        pctChange: row.pctChange === null ? null : cellNumber(row.pctChange),
      })),
      period: current,
      storeScope: "all",
      durationMs,
      fetchLimit,
    });
  }
}
