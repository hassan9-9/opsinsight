import { Injectable } from "@nestjs/common";
import {
  describeDatasetArgsSchema,
  type DescribeDatasetArgs,
  type ToolResult,
} from "@opsinsight/shared";

import { cellString } from "../result";
import { buildDescribeDatasetSql } from "../sql/builders";
import { QueryRunner } from "../sql/query-runner";
import type { AnalyticalTool, ToolContext } from "../tool.types";

@Injectable()
export class DescribeDatasetTool implements AnalyticalTool<DescribeDatasetArgs> {
  readonly name = "describeDataset";
  readonly description =
    "Return the dataset date range, stores, categories, and row counts. Use this to ground questions before other tools.";
  readonly argsSchema = describeDatasetArgsSchema;

  constructor(private readonly runner: QueryRunner) {}

  async execute(_args: DescribeDatasetArgs, ctx: ToolContext): Promise<ToolResult> {
    const started = Date.now();
    const sql = buildDescribeDatasetSql(ctx.datasetId);
    const [datasetResult, storesResult, categoriesResult] = await Promise.all([
      this.runner.query<Record<string, unknown>>(sql.dataset),
      this.runner.query<Record<string, unknown>>(sql.stores),
      this.runner.query<Record<string, unknown>>(sql.categories),
    ]);
    const dataset = datasetResult.rows[0];
    if (!dataset) {
      throw new Error("Dataset not found");
    }

    const rowCounts =
      dataset.rowCounts && typeof dataset.rowCounts === "object"
        ? (dataset.rowCounts as Record<string, unknown>)
        : {};

    const rows = [
      {
        kind: "dataset",
        name: cellString(dataset.name),
        status: cellString(dataset.status),
        dateFrom: cellString(dataset.dateFrom),
        dateTo: cellString(dataset.dateTo),
        stores: Number(rowCounts.stores ?? storesResult.rows.length),
        categories: Number(rowCounts.categories ?? categoriesResult.rows.length),
        products: Number(rowCounts.products ?? 0),
        salesLines: Number(rowCounts.salesLines ?? 0),
        inventorySnapshots: Number(rowCounts.inventorySnapshots ?? 0),
      },
      ...storesResult.rows.map((store) => ({
        kind: "store",
        storeId: cellString(store.id),
        storeExternalId: cellString(store.externalId),
        storeName: cellString(store.name),
      })),
      ...categoriesResult.rows.map((category) => ({
        kind: "category",
        categoryId: cellString(category.id),
        categoryName: cellString(category.name),
      })),
    ];

    return {
      columns: [
        { key: "kind", label: "Kind", type: "string" },
        { key: "name", label: "Name", type: "string" },
        { key: "status", label: "Status", type: "string" },
        { key: "dateFrom", label: "Date from", type: "date" },
        { key: "dateTo", label: "Date to", type: "date" },
        { key: "stores", label: "Stores", type: "number" },
        { key: "categories", label: "Categories", type: "number" },
        { key: "products", label: "Products", type: "number" },
        { key: "salesLines", label: "Sales lines", type: "number" },
        { key: "inventorySnapshots", label: "Inventory snapshots", type: "number" },
        { key: "storeId", label: "Store id", type: "string" },
        { key: "storeExternalId", label: "Store external id", type: "string" },
        { key: "storeName", label: "Store name", type: "string" },
        { key: "categoryId", label: "Category id", type: "string" },
        { key: "categoryName", label: "Category name", type: "string" },
      ],
      rows,
      meta: {
        period: ctx.dateFrom && ctx.dateTo ? { from: ctx.dateFrom, to: ctx.dateTo } : null,
        storeScope: "all",
        rowCount: rows.length,
        truncated: false,
        durationMs: Date.now() - started,
      },
    };
  }
}
