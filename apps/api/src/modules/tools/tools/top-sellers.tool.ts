import { Injectable } from "@nestjs/common";
import { topSellersArgsSchema, type TopSellersArgs, type ToolResult } from "@opsinsight/shared";

import { resolvePeriod } from "../period";
import { cellNumber, cellString, clampLimit, shapeToolResult } from "../result";
import { buildTopSellersSql } from "../sql/builders";
import { QueryRunner } from "../sql/query-runner";
import type { AnalyticalTool, ToolContext } from "../tool.types";

@Injectable()
export class TopSellersTool implements AnalyticalTool<TopSellersArgs> {
  readonly name = "topSellers";
  readonly description =
    "Rank products by quantity or net revenue for a period. Optional storeIds and limit.";
  readonly argsSchema = topSellersArgsSchema;

  constructor(private readonly runner: QueryRunner) {}

  async execute(args: TopSellersArgs, ctx: ToolContext): Promise<ToolResult> {
    const period = resolvePeriod(args.period, ctx);
    const fetchLimit = clampLimit(args.limit, {
      defaultLimit: ctx.rowLimitDefault,
      maxLimit: ctx.rowLimitMax,
    });
    const sql = buildTopSellersSql({
      datasetId: ctx.datasetId,
      period,
      storeIds: args.storeIds,
      metric: args.metric,
      limit: fetchLimit + 1,
    });
    const { rows, durationMs } = await this.runner.query<Record<string, unknown>>(sql);

    return shapeToolResult({
      columns: [
        { key: "productId", label: "Product id", type: "string" },
        { key: "productExternalId", label: "SKU", type: "string" },
        { key: "productName", label: "Product", type: "string" },
        { key: "category", label: "Category", type: "string" },
        { key: "quantity", label: "Quantity", type: "number" },
        { key: "netRevenue", label: "Net revenue", type: "number" },
      ],
      rows: rows.map((row) => ({
        productId: cellString(row.productId),
        productExternalId: cellString(row.productExternalId),
        productName: cellString(row.productName),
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
