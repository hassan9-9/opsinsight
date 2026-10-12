import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { Logger } from "nestjs-pino";

import { PrismaClient } from "../generated/prisma/client";
import { AppConfigService } from "../config/config.service";

/**
 * Runtime client. Uses DATABASE_URL (the pooled URL when the host provides one).
 * Migrations and the seed script use DIRECT_URL from prisma.config.ts / the seed env.
 */

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(
    config: AppConfigService,
    private readonly logger: Logger,
  ) {
    const adapter = new PrismaPg({
      connectionString: config.get("DATABASE_URL"),
      connectionTimeoutMillis: 2_000,
      max: 10,
    });
    super({ adapter });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
    } catch (error) {
      // Readiness reports postgres down. A failed connect must not crash the process,
      // or a stopped database turns into a restart loop.
      const name = error instanceof Error ? error.name : "UnknownError";
      this.logger.warn({ errName: name }, "Prisma connect failed");
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
