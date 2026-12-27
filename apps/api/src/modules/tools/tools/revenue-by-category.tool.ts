import { Injectable } from "@nestjs/common";
import {
  revenueByCategoryArgsSchema,
  type RevenueByCategoryArgs,
  type ToolResult,
} from "@opsinsight/shared";

import { resolvePeriod } from "../period";
import { cellNumber, cellString, clampLimit, shapeToolResult } from "../result";
import { buildRevenueByCategorySql } from "../sql/builders";
import { QueryRunner } from "../sql/query-runner";
import type { AnalyticalTool, ToolContext } from "../tool.types";

@Injectable()
export class RevenueByCategoryTool implements AnalyticalTool<RevenueByCategoryArgs> {
  readonly name = "revenueByCategory";
  readonly description =
    "Break down net revenue and quantity by product category for a period. Optional storeIds.";
  readonly argsSchema = revenueByCategoryArgsSchema;

  constructor(private readonly runner: QueryRunner) {}

  async execute(args: RevenueByCategoryArgs, ctx: ToolContext): Promise<ToolResult> {
    const period = resolvePeriod(args.period, ctx);
    const fetchLimit = clampLimit(undefined, {
      defaultLimit: ctx.rowLimitDefault,
      maxLimit: ctx.rowLimitMax,
    });
    const sql = buildRevenueByCategorySql({
      datasetId: ctx.datasetId,
      period,
      storeIds: args.storeIds,
      limit: fetchLimit + 1,
    });
    const { rows, durationMs } = await this.runner.query<Record<string, unknown>>(sql);

    return shapeToolResult({
      columns: [
        { key: "categoryId", label: "Category id", type: "string" },
        { key: "category", label: "Category", type: "string" },
        { key: "quantity", label: "Quantity", type: "number" },
        { key: "netRevenue", label: "Net revenue", type: "number" },
      ],
      rows: rows.map((row) => ({
        categoryId: cellString(row.categoryId),
        category: cellString(row.category),
        quantity: cellNumber(row.quantity),
        netRevenue: cellNumber(row.netRevenue),
      })),
      period,
      storeScope: args.storeIds?.length ? "filtered" : "all",
      durationMs,
      fetchLimit,
    });
  }
}
