import { Injectable } from "@nestjs/common";
import { productTrendArgsSchema, type ProductTrendArgs, type ToolResult } from "@opsinsight/shared";

import { AppException } from "../../../common/errors/app.exception";
import { resolvePeriod } from "../period";
import { cellNumber, cellString, clampLimit, shapeToolResult } from "../result";
import { buildFindProductSql, buildProductTrendSql } from "../sql/builders";
import { QueryRunner } from "../sql/query-runner";
import type { AnalyticalTool, ToolContext } from "../tool.types";

@Injectable()
export class ProductTrendTool implements AnalyticalTool<ProductTrendArgs> {
  readonly name = "productTrend";
  readonly description =
    "Time series of quantity and net revenue for one product (by id or exact name) at day, week, or month granularity.";
  readonly argsSchema = productTrendArgsSchema;

  constructor(private readonly runner: QueryRunner) {}

  async execute(args: ProductTrendArgs, ctx: ToolContext): Promise<ToolResult> {
    const period = resolvePeriod(args.period, ctx);
    const product = await this.findProduct(ctx.datasetId, args);
    const fetchLimit = clampLimit(undefined, {
      defaultLimit: ctx.rowLimitDefault,
      maxLimit: ctx.rowLimitMax,
    });
    const sql = buildProductTrendSql({
      datasetId: ctx.datasetId,
      period,
      productId: product.id,
      granularity: args.granularity,
      limit: fetchLimit + 1,
    });
    const { rows, durationMs } = await this.runner.query<Record<string, unknown>>(sql);

    return shapeToolResult({
      columns: [
        { key: "bucket", label: "Period", type: "date" },
        { key: "productId", label: "Product id", type: "string" },
        { key: "productName", label: "Product", type: "string" },
        { key: "quantity", label: "Quantity", type: "number" },
        { key: "netRevenue", label: "Net revenue", type: "number" },
      ],
      rows: rows.map((row) => ({
        bucket: cellString(row.bucket),
        productId: product.id,
        productName: product.name,
        quantity: cellNumber(row.quantity),
        netRevenue: cellNumber(row.netRevenue),
      })),
      period,
      storeScope: "all",
      durationMs,
      fetchLimit,
    });
  }

  private async findProduct(
    datasetId: string,
    args: ProductTrendArgs,
  ): Promise<{ id: string; name: string }> {
    const { rows } = await this.runner.query<{ id: string; name: string }>(
      buildFindProductSql({
        datasetId,
        productId: args.productId,
        productName: args.productName,
      }),
    );
    const product = rows[0];
    if (!product) {
      throw AppException.notFound("Product", args.productId ?? args.productName);
    }
    return { id: cellString(product.id), name: cellString(product.name) };
  }
}
