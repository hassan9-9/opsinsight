import { Module } from "@nestjs/common";

import { ReportsQueueModule } from "../reports/reports.queue.module";
import { HealthController } from "./health.controller";
import { HealthService } from "./health.service";

@Module({
  imports: [ReportsQueueModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
