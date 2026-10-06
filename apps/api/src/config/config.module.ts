import { Global, Module } from "@nestjs/common";
import { ConfigModule as NestConfigModule } from "@nestjs/config";

import { validateEnv } from "./env.schema";
import { AppConfigService } from "./config.service";

/**
 * Loads and validates environment configuration once, then exposes a typed AppConfigService
 * everywhere. Modules never read process.env directly.
 */
@Global()
@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // .env is read for local development only; deployed environments inject real variables.
      envFilePath: [".env"],
      validate: validateEnv,
    }),
  ],
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}
