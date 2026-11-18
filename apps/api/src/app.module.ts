import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { LoggerModule } from "nestjs-pino";
import { ZodValidationPipe } from "nestjs-zod";

import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { RolesGuard } from "./common/guards/roles.guard";
import { EnvelopeInterceptor } from "./common/interceptors/envelope.interceptor";
import { AppConfigModule } from "./config/config.module";
import { AppConfigService } from "./config/config.service";
import { AiModule } from "./modules/ai/ai.module";
import { AuditModule } from "./modules/audit/audit.module";
import { AuthModule } from "./modules/auth/auth.module";
import { ChatModule } from "./modules/chat/chat.module";
import { DatasetsModule } from "./modules/datasets/datasets.module";
import { HealthModule } from "./modules/health/health.module";
import { ReportsModule } from "./modules/reports/reports.module";
import { ToolsModule } from "./modules/tools/tools.module";
import { UsersModule } from "./modules/users/users.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        pinoHttp: {
          level: config.get("LOG_LEVEL"),
          // req.id is set by correlationIdMiddleware (see main.ts) before pino-http runs.
          genReqId: (req) => (req as { id?: string }).id ?? "unknown",
          customProps: (req) => ({ correlationId: (req as { id?: string }).id }),
          redact: {
            paths: ["req.headers.authorization", "req.headers.cookie", "res.headers['set-cookie']"],
            censor: "[redacted]",
          },
          autoLogging: {
            // Health probes are noisy and carry no business value in logs.
            ignore: (req) => (req.url ?? "").startsWith("/api/v1/health"),
          },
          transport:
            config.isDevelopment && config.get("LOG_PRETTY")
              ? { target: "pino-pretty", options: { colorize: true, singleLine: true } }
              : undefined,
        },
      }),
    }),
    PrismaModule,
    RedisModule,
    AuthModule,
    UsersModule,
    DatasetsModule,
    AuditModule,
    ToolsModule,
    AiModule,
    ChatModule,
    ReportsModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
