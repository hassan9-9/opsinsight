import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { DatasetsModule } from "../datasets/datasets.module";
import { QueryRunner } from "./sql/query-runner";
import { ToolRegistry } from "./tool.registry";
import { DecliningProductsTool } from "./tools/declining-products.tool";
import { DescribeDatasetTool } from "./tools/describe-dataset.tool";
import { LowStockTool } from "./tools/low-stock.tool";
import { ProductTrendTool } from "./tools/product-trend.tool";
import { RevenueByCategoryTool } from "./tools/revenue-by-category.tool";
import { SalesSummaryTool } from "./tools/sales-summary.tool";
import { TopSellersTool } from "./tools/top-sellers.tool";
import { ToolsController } from "./tools.controller";
import { ToolsService } from "./tools.service";

@Module({
  imports: [AuditModule, DatasetsModule],
  controllers: [ToolsController],
  providers: [
    QueryRunner,
    DescribeDatasetTool,
    SalesSummaryTool,
    TopSellersTool,
    RevenueByCategoryTool,
    ProductTrendTool,
    DecliningProductsTool,
    LowStockTool,
    ToolRegistry,
    ToolsService,
  ],
  exports: [ToolsService, ToolRegistry, DescribeDatasetTool],
})
export class ToolsModule {}
