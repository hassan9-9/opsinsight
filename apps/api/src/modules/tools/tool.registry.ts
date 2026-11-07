import { Injectable, OnModuleInit } from "@nestjs/common";

import type { AnalyticalTool } from "./tool.types";
import { DecliningProductsTool } from "./tools/declining-products.tool";
import { DescribeDatasetTool } from "./tools/describe-dataset.tool";
import { LowStockTool } from "./tools/low-stock.tool";
import { ProductTrendTool } from "./tools/product-trend.tool";
import { RevenueByCategoryTool } from "./tools/revenue-by-category.tool";
import { SalesSummaryTool } from "./tools/sales-summary.tool";
import { TopSellersTool } from "./tools/top-sellers.tool";

/**
 * Allowlist of analytical tools. The model (P5) and the debug endpoint may only call names
 * registered here.
 */
@Injectable()
export class ToolRegistry implements OnModuleInit {
  private readonly byName = new Map<string, AnalyticalTool>();

  constructor(
    describeDataset: DescribeDatasetTool,
    salesSummary: SalesSummaryTool,
    topSellers: TopSellersTool,
    revenueByCategory: RevenueByCategoryTool,
    productTrend: ProductTrendTool,
    decliningProducts: DecliningProductsTool,
    lowStock: LowStockTool,
  ) {
    for (const tool of [
      describeDataset,
      salesSummary,
      topSellers,
      revenueByCategory,
      productTrend,
      decliningProducts,
      lowStock,
    ]) {
      this.byName.set(tool.name, tool);
    }
  }

  onModuleInit(): void {
    if (this.byName.size !== 7) {
      throw new Error(`Expected 7 tools, registered ${this.byName.size}`);
    }
  }

  get(name: string): AnalyticalTool | undefined {
    return this.byName.get(name);
  }

  list(): AnalyticalTool[] {
    return [...this.byName.values()];
  }
}
