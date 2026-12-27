import { Module } from "@nestjs/common";
import { LoggerModule } from "nestjs-pino";

import { AppConfigModule } from "./config/config.module";
import { AppConfigService } from "./config/config.service";
import { AiModule } from "./modules/ai/ai.module";
import { AuditModule } from "./modules/audit/audit.module";
import { ReportsWorkerModule } from "./modules/reports/reports-worker.module";
import { ToolsModule } from "./modules/tools/tools.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";

/**
 * Nest application context for the BullMQ worker process (no HTTP listener).
 * Entrypoint: worker.ts. The HTTP AppModule registers the producer only.
 */
@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        pinoHttp: {
          level: config.get("LOG_LEVEL"),
          autoLogging: false,
          transport:
            config.isDevelopment && config.get("LOG_PRETTY")
              ? { target: "pino-pretty", options: { colorize: true, singleLine: true } }
              : undefined,
        },
      }),
    }),
    PrismaModule,
    RedisModule,
    AuditModule,
    ToolsModule,
    AiModule,
    ReportsWorkerModule,
  ],
})
export class WorkerModule {}
