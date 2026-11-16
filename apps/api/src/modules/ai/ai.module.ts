import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { ToolsModule } from "../tools/tools.module";
import { AiService } from "./ai.service";
import { AiToolAdapter } from "./ai-tool.adapter";
import { BudgetGuard } from "./budget-guard";
import { ChartMapper } from "./chart-mapper";
import { PromptBuilder } from "./prompt-builder";

@Module({
  imports: [ToolsModule, AuditModule],
  providers: [AiService, AiToolAdapter, PromptBuilder, BudgetGuard, ChartMapper],
  exports: [AiService, BudgetGuard, ChartMapper, PromptBuilder],
})
export class AiModule {}
