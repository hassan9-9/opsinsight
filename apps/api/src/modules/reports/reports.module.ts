import { Module } from "@nestjs/common";

import { DatasetsModule } from "../datasets/datasets.module";
import { ReportsController } from "./reports.controller";
import { ReportsQueueModule } from "./reports.queue.module";
import { ReportsService } from "./reports.service";

/** HTTP app: queue producer + REST API. The processor is registered only in WorkerModule. */
@Module({
  imports: [ReportsQueueModule, DatasetsModule],
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService, ReportsQueueModule],
})
export class ReportsModule {}
