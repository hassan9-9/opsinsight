import "dotenv/config";
import "reflect-metadata";

import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";

import { WorkerModule } from "./worker.module";
import { APP_VERSION } from "./version";

/**
 * BullMQ worker entrypoint. Same image as the API; no HTTP server.
 * Graceful shutdown waits for the active report job (ReportsProcessor.onModuleDestroy)
 * then disconnects Prisma via Nest lifecycle hooks.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    bufferLogs: true,
  });
  app.enableShutdownHooks();
  const logger = app.get(Logger);
  app.useLogger(logger);
  logger.log(`OpsInsight reports worker ${APP_VERSION} started`);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
