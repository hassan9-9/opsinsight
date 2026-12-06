import { Injectable } from "@nestjs/common";
import type {
  AuditFiltersResponse,
  LlmCallAuditQuery,
  LlmCallAuditRow,
  PaginatedMeta,
  ToolCallAuditQuery,
  ToolCallAuditRow,
  UsageDailyQuery,
  UsageDailyRow,
} from "@opsinsight/shared";
import { Prisma } from "../../generated/prisma/client";

import { PrismaService } from "../../prisma/prisma.service";
import {
  clampPagination,
  deriveAuditSource,
  llmCallWhere,
  resolveUsageRange,
  toolCallWhere,
  zeroFillUsageDays,
} from "./audit-query";

export type Paginated<T> = { success: true; data: T; meta: PaginatedMeta };

/**
 * Read-side queries for ToolCallAudit / LlmCallAudit. Prisma access stays inside the audit module.
 */
@Injectable()
export class AuditQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async listToolCalls(query: ToolCallAuditQuery): Promise<Paginated<ToolCallAuditRow[]>> {
    const { page, pageSize, skip } = clampPagination(query.page, query.pageSize);
    const where = toolCallWhere(query);

    const [total, rows] = await Promise.all([
      this.prisma.toolCallAudit.count({ where }),
      this.prisma.toolCallAudit.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        include: {
          user: { select: { id: true, email: true } },
          dataset: { select: { id: true, name: true } },
          message: { select: { threadId: true } },
        },
      }),
    ]);

    const data: ToolCallAuditRow[] = rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      user: row.user,
      dataset: row.dataset,
      toolName: row.toolName,
      args: row.args,
      rowCount: row.rowCount,
      durationMs: row.durationMs,
      status: row.status,
      error: row.error,
      correlationId: row.correlationId,
      messageId: row.messageId,
      reportId: row.reportId,
      threadId: row.message?.threadId ?? null,
      source: deriveAuditSource(row.messageId, row.reportId),
    }));

    return { success: true, data, meta: { page, pageSize, total } };
  }

  async listLlmCalls(query: LlmCallAuditQuery): Promise<Paginated<LlmCallAuditRow[]>> {
    const { page, pageSize, skip } = clampPagination(query.page, query.pageSize);
    const where = llmCallWhere(query);

    const [total, rows] = await Promise.all([
      this.prisma.llmCallAudit.count({ where }),
      this.prisma.llmCallAudit.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        include: {
          user: { select: { id: true, email: true } },
          message: { select: { threadId: true } },
        },
      }),
    ]);

    const data: LlmCallAuditRow[] = rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      user: row.user,
      model: row.model,
      promptTokens: row.promptTokens,
      completionTokens: row.completionTokens,
      durationMs: row.durationMs,
      costEstimate: Number(row.costEstimate),
      status: row.status,
      correlationId: row.correlationId,
      messageId: row.messageId,
      reportId: row.reportId,
      threadId: row.message?.threadId ?? null,
    }));

    return { success: true, data, meta: { page, pageSize, total } };
  }

  async usageDaily(query: UsageDailyQuery): Promise<UsageDailyRow[]> {
    const { from, to } = resolveUsageRange(query);
    const fromTs = new Date(`${from}T00:00:00.000Z`);
    const toTs = new Date(`${to}T23:59:59.999Z`);

    const llmRows = await this.prisma.$queryRaw<
      Array<{
        day: Date;
        requests: bigint;
        promptTokens: bigint;
        completionTokens: bigint;
        costEstimate: Prisma.Decimal | number;
        errors: bigint;
      }>
    >`
      SELECT
        (date_trunc('day', "createdAt" AT TIME ZONE 'UTC'))::date AS day,
        COUNT(*)::bigint AS requests,
        COALESCE(SUM("promptTokens"), 0)::bigint AS "promptTokens",
        COALESCE(SUM("completionTokens"), 0)::bigint AS "completionTokens",
        COALESCE(SUM("costEstimate"), 0) AS "costEstimate",
        COUNT(*) FILTER (WHERE status = 'ERROR')::bigint AS errors
      FROM app."LlmCallAudit"
      WHERE "createdAt" >= ${fromTs} AND "createdAt" <= ${toTs}
      GROUP BY 1
      ORDER BY 1
    `;

    const toolRows = await this.prisma.$queryRaw<
      Array<{ day: Date; toolCalls: bigint; errors: bigint }>
    >`
      SELECT
        (date_trunc('day', "createdAt" AT TIME ZONE 'UTC'))::date AS day,
        COUNT(*)::bigint AS "toolCalls",
        COUNT(*) FILTER (WHERE status = 'ERROR')::bigint AS errors
      FROM app."ToolCallAudit"
      WHERE "createdAt" >= ${fromTs} AND "createdAt" <= ${toTs}
      GROUP BY 1
      ORDER BY 1
    `;

    const llmByDay = new Map(
      llmRows.map((row) => [
        toIsoDay(row.day),
        {
          requests: Number(row.requests),
          promptTokens: Number(row.promptTokens),
          completionTokens: Number(row.completionTokens),
          costEstimate: Number(row.costEstimate),
          llmErrors: Number(row.errors),
        },
      ]),
    );
    const toolByDay = new Map(
      toolRows.map((row) => [
        toIsoDay(row.day),
        { toolCalls: Number(row.toolCalls), toolErrors: Number(row.errors) },
      ]),
    );

    const merged = [...new Set([...llmByDay.keys(), ...toolByDay.keys()])].map((day) => {
      const llm = llmByDay.get(day);
      const tool = toolByDay.get(day);
      return {
        day,
        requests: llm?.requests ?? 0,
        promptTokens: llm?.promptTokens ?? 0,
        completionTokens: llm?.completionTokens ?? 0,
        costEstimate: llm?.costEstimate ?? 0,
        toolCalls: tool?.toolCalls ?? 0,
        errors: (llm?.llmErrors ?? 0) + (tool?.toolErrors ?? 0),
      };
    });

    return zeroFillUsageDays(from, to, merged);
  }

  async filters(): Promise<AuditFiltersResponse> {
    const [toolNames, models, users, datasets] = await Promise.all([
      this.prisma.toolCallAudit.findMany({
        distinct: ["toolName"],
        select: { toolName: true },
        orderBy: { toolName: "asc" },
      }),
      this.prisma.llmCallAudit.findMany({
        distinct: ["model"],
        select: { model: true },
        orderBy: { model: "asc" },
      }),
      this.prisma.user.findMany({
        where: { deletedAt: null },
        select: { id: true, email: true },
        orderBy: { email: "asc" },
        take: 500,
      }),
      this.prisma.dataset.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
        take: 500,
      }),
    ]);

    return {
      toolNames: toolNames.map((row) => row.toolName),
      models: models.map((row) => row.model),
      users,
      datasets,
    };
  }
}

function toIsoDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}
