import { Injectable } from "@nestjs/common";
import { lowStockArgsSchema, type LowStockArgs, type ToolResult } from "@opsinsight/shared";

import { AppException } from "../../../common/errors/app.exception";
import { formatUtcDate, parseUtcDate } from "../period";
import { cellNumber, cellString, clampLimit, shapeToolResult } from "../result";
import { buildLatestInventoryDateSql, buildLowStockSql } from "../sql/builders";
import { QueryRunner } from "../sql/query-runner";
import type { AnalyticalTool, ToolContext } from "../tool.types";

@Injectable()
export class LowStockTool implements AnalyticalTool<LowStockArgs> {
  readonly name = "lowStock";
  readonly description =
    "Inventory rows below an absolute threshold or below each product's reorderLevel on a snapshot date (defaults to the latest snapshot).";
  readonly argsSchema = lowStockArgsSchema;

  constructor(private readonly runner: QueryRunner) {}

  async execute(args: LowStockArgs, ctx: ToolContext): Promise<ToolResult> {
    const asOfDate = args.asOfDate ?? (await this.latestSnapshot(ctx.datasetId, args.storeIds));
    if (ctx.dateTo && asOfDate > ctx.dateTo) {
      throw AppException.validation(
        `asOfDate ${asOfDate} is after the dataset dateTo ${ctx.dateTo}`,
      );
    }
    if (ctx.dateFrom && asOfDate < ctx.dateFrom) {
      throw AppException.validation(
        `asOfDate ${asOfDate} is before the dataset dateFrom ${ctx.dateFrom}`,
      );
    }

    const fetchLimit = clampLimit(undefined, {
      defaultLimit: ctx.rowLimitDefault,
      maxLimit: ctx.rowLimitMax,
    });
    const mode =
      args.reorderLevel === true
        ? ({ kind: "reorderLevel" } as const)
        : ({ kind: "threshold", value: args.threshold ?? 0 } as const);

    const sql = buildLowStockSql({
      datasetId: ctx.datasetId,
      asOfDate,
      storeIds: args.storeIds,
      mode,
      limit: fetchLimit + 1,
    });
    const { rows, durationMs } = await this.runner.query<Record<string, unknown>>(sql);

    return shapeToolResult({
      columns: [
        { key: "snapshotDate", label: "Snapshot date", type: "date" },
        { key: "storeId", label: "Store id", type: "string" },
        { key: "storeExternalId", label: "Store external id", type: "string" },
        { key: "storeName", label: "Store", type: "string" },
        { key: "productId", label: "Product id", type: "string" },
        { key: "productExternalId", label: "SKU", type: "string" },
        { key: "productName", label: "Product", type: "string" },
        { key: "onHandQty", label: "On hand", type: "number" },
        { key: "reorderLevel", label: "Reorder level", type: "number" },
      ],
      rows: rows.map((row) => ({
        snapshotDate: cellString(row.snapshotDate),
        storeId: cellString(row.storeId),
        storeExternalId: cellString(row.storeExternalId),
        storeName: cellString(row.storeName),
        productId: cellString(row.productId),
        productExternalId: cellString(row.productExternalId),
        productName: cellString(row.productName),
        onHandQty: cellNumber(row.onHandQty),
        reorderLevel: cellNumber(row.reorderLevel),
      })),
      period: { from: asOfDate, to: asOfDate },
      storeScope: args.storeIds?.length ? "filtered" : "all",
      durationMs,
      fetchLimit,
    });
  }

  private async latestSnapshot(datasetId: string, storeIds?: string[]): Promise<string> {
    const { rows } = await this.runner.query<{ snapshotDate: unknown }>(
      buildLatestInventoryDateSql(datasetId, storeIds),
    );
    const value = rows[0]?.snapshotDate;
    if (!value) {
      throw AppException.conflict("No inventory snapshots exist for this dataset");
    }
    if (value instanceof Date) return formatUtcDate(value);
    const asString = cellString(value);
    // Validate shape; throws if not YYYY-MM-DD.
    parseUtcDate(asString);
    return asString;
  }
}
