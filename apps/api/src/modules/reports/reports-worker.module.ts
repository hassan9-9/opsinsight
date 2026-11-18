import { Module } from "@nestjs/common";

import { AiModule } from "../ai/ai.module";
import { ToolsModule } from "../tools/tools.module";
import { ReportsProcessor } from "./reports.processor";
import { ReportsQueueModule } from "./reports.queue.module";

/** Worker app: queue processor only (no HTTP controllers). */
@Module({
  imports: [ReportsQueueModule, ToolsModule, AiModule],
  providers: [ReportsProcessor],
})
export class ReportsWorkerModule {}
