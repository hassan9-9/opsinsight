import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { AppConfigService } from "../../config/config.service";
import { bullmqConnectionFromUrl } from "../../redis/bullmq-connection";
import { REPORTS_QUEUE } from "./reports.constants";

/**
 * Registers BullMQ root connection + the `reports` queue. Imported by the HTTP app (producer)
 * and the worker (processor). Connection options are built from REDIS_URL; the shared ioredis
 * client is not reused.
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        connection: bullmqConnectionFromUrl(config.get("REDIS_URL")),
        defaultJobOptions: {
          attempts: config.get("REPORTS_JOB_ATTEMPTS"),
          backoff: { type: "exponential" as const, delay: 5_000 },
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      }),
    }),
    BullModule.registerQueue({ name: REPORTS_QUEUE }),
  ],
  exports: [BullModule],
})
export class ReportsQueueModule {}
