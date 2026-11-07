import { Injectable } from "@nestjs/common";
import { salesSummaryArgsSchema, type SalesSummaryArgs, type ToolResult } from "@opsinsight/shared";

import { resolvePeriod } from "../period";
import { cellNumber, cellString, clampLimit, shapeToolResult } from "../result";
import { buildSalesSummarySql } from "../sql/builders";
import { QueryRunner } from "../sql/query-runner";
import type { AnalyticalTool, ToolContext } from "../tool.types";

@Injectable()
export class SalesSummaryTool implements AnalyticalTool<SalesSummaryArgs> {
  readonly name = "salesSummary";
  readonly description =
    "Summarize sales by day, week, month, or store for a period. Optional storeIds narrow the scope.";
  readonly argsSchema = salesSummaryArgsSchema;

  constructor(private readonly runner: QueryRunner) {}

  async execute(args: SalesSummaryArgs, ctx: ToolContext): Promise<ToolResult> {
    const period = resolvePeriod(args.period, ctx);
    const fetchLimit = clampLimit(undefined, {
      defaultLimit: ctx.rowLimitDefault,
      maxLimit: ctx.rowLimitMax,
    });
    const sql = buildSalesSummarySql({
      datasetId: ctx.datasetId,
      period,
      storeIds: args.storeIds,
      groupBy: args.groupBy,
      limit: fetchLimit + 1,
    });
    const { rows, durationMs } = await this.runner.query<Record<string, unknown>>(sql);

    if (args.groupBy === "store") {
      return shapeToolResult({
        columns: [
          { key: "storeId", label: "Store id", type: "string" },
          { key: "storeExternalId", label: "Store external id", type: "string" },
          { key: "storeName", label: "Store", type: "string" },
          { key: "quantity", label: "Quantity", type: "number" },
          { key: "netRevenue", label: "Net revenue", type: "number" },
        ],
        rows: rows.map((row) => ({
          storeId: cellString(row.storeId),
          storeExternalId: cellString(row.storeExternalId),
          storeName: cellString(row.storeName),
          quantity: cellNumber(row.quantity),
          netRevenue: cellNumber(row.netRevenue),
        })),
        period,
        storeScope: args.storeIds?.length ? "filtered" : "all",
        durationMs,
        fetchLimit,
      });
    }

    return shapeToolResult({
      columns: [
        { key: "bucket", label: "Period", type: "date" },
        { key: "quantity", label: "Quantity", type: "number" },
        { key: "netRevenue", label: "Net revenue", type: "number" },
      ],
      rows: rows.map((row) => ({
        bucket: cellString(row.bucket),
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
