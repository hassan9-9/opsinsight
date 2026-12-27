import { Injectable } from "@nestjs/common";

import { Prisma } from "../../../generated/prisma/client";
import { AppConfigService } from "../../../config/config.service";
import { PrismaService } from "../../../prisma/prisma.service";

/**
 * Runs a parameterized sandbox query with a statement timeout and returns the raw rows.
 * The timeout is set with SET LOCAL so it applies only inside this transaction.
 */
@Injectable()
export class QueryRunner {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async query<T extends Record<string, unknown>>(
    sql: Prisma.Sql,
  ): Promise<{
    rows: T[];
    durationMs: number;
  }> {
    const timeoutMs = this.config.get("TOOL_STATEMENT_TIMEOUT_MS");
    const started = Date.now();
    const rows = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw(
        Prisma.sql`SELECT set_config('statement_timeout', ${String(timeoutMs)}, true)`,
      );
      return tx.$queryRaw<T[]>(sql);
    });
    return { rows, durationMs: Date.now() - started };
  }
}

/** Expose the Sql object's text and bound values for unit tests. */
export function sqlParts(sql: Prisma.Sql): { text: string; values: unknown[] } {
  return { text: sql.sql, values: [...sql.values] };
}
