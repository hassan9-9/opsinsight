import "reflect-metadata";

import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { Logger } from "nestjs-pino";
import { cleanupOpenApiDoc } from "nestjs-zod";

import { AppModule } from "./app.module";
import { correlationIdMiddleware } from "./common/correlation-id";
import { AppConfigService } from "./config/config.service";
import { REFRESH_COOKIE_NAME } from "./modules/auth/refresh-token";
import { APP_VERSION } from "./version";

export const API_PREFIX = "api/v1";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);

  const config = app.get(AppConfigService);

  // Correlation id must be assigned before pino-http logs the request.
  app.use(correlationIdMiddleware);
  app.use(cookieParser());
  app.use(helmet());
  app.enableCors({
    origin: config.get("CORS_ORIGIN"),
    credentials: true,
    exposedHeaders: ["x-request-id"],
  });
  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();
  // Behind Vercel rewrites / an ALB the client IP and protocol arrive in X-Forwarded-* headers.
  // Production sets TRUST_PROXY_HOPS=2 (Vercel edge, then ALB) so req.ip and the throttler see the client.
  app.set("trust proxy", config.get("TRUST_PROXY_HOPS"));

  if (!config.isProduction) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle("OpsInsight API")
        .setDescription("AI operations assistant: datasets, questions, reports, audit.")
        .setVersion(APP_VERSION)
        .addBearerAuth()
        .addCookieAuth(REFRESH_COOKIE_NAME, {
          type: "apiKey",
          in: "cookie",
          name: REFRESH_COOKIE_NAME,
        })
        .build(),
    );
    SwaggerModule.setup("docs", app, cleanupOpenApiDoc(document));
  }

  const port = config.get("PORT");
  await app.listen(port);
  logger.log(`OpsInsight API ${APP_VERSION} listening on http://localhost:${port}/${API_PREFIX}`);
  if (!config.isProduction) {
    logger.log(`OpenAPI docs at http://localhost:${port}/docs`);
  }
}

bootstrap().catch((error: unknown) => {
  // Logger may not exist yet (e.g. invalid env). Fall back to stderr and fail the process.
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
