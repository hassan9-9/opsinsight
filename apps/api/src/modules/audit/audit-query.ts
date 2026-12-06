import type {
  AuditSource,
  LlmCallAuditQuery,
  ToolCallAuditQuery,
  UsageDailyQuery,
  UsageDailyRow,
} from "@opsinsight/shared";

import type { Prisma } from "../../generated/prisma/client";

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

export type Pagination = { page: number; pageSize: number; skip: number };

/** Clamp page / pageSize and compute Prisma skip. */
export function clampPagination(page?: number, pageSize?: number): Pagination {
  const safePage =
    Number.isFinite(page) && (page as number) > 0 ? Math.floor(page as number) : DEFAULT_PAGE;
  const rawSize =
    Number.isFinite(pageSize) && (pageSize as number) > 0
      ? Math.floor(pageSize as number)
      : DEFAULT_PAGE_SIZE;
  const safeSize = Math.min(MAX_PAGE_SIZE, Math.max(1, rawSize));
  return { page: safePage, pageSize: safeSize, skip: (safePage - 1) * safeSize };
}

/** Inclusive UTC day bounds for ISO date filters (YYYY-MM-DD). */
export function createdAtRange(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  if (!from && !to) return undefined;
  const filter: Prisma.DateTimeFilter = {};
  if (from) filter.gte = new Date(`${from}T00:00:00.000Z`);
  if (to) filter.lte = new Date(`${to}T23:59:59.999Z`);
  return filter;
}

export function deriveAuditSource(messageId: string | null, reportId: string | null): AuditSource {
  if (messageId) return "chat";
  if (reportId) return "report";
  return "debug";
}

export function sourceWhere(source: AuditSource): Prisma.ToolCallAuditWhereInput {
  switch (source) {
    case "chat":
      return { messageId: { not: null } };
    case "report":
      return { reportId: { not: null }, messageId: null };
    case "debug":
      return { messageId: null, reportId: null };
  }
}

export function toolCallWhere(query: ToolCallAuditQuery): Prisma.ToolCallAuditWhereInput {
  const where: Prisma.ToolCallAuditWhereInput = {};
  if (query.userId) where.userId = query.userId;
  if (query.datasetId) where.datasetId = query.datasetId;
  if (query.toolName) where.toolName = query.toolName;
  if (query.status) where.status = query.status;
  if (query.source) Object.assign(where, sourceWhere(query.source));
  const createdAt = createdAtRange(query.from, query.to);
  if (createdAt) where.createdAt = createdAt;
  return where;
}

export function llmCallWhere(query: LlmCallAuditQuery): Prisma.LlmCallAuditWhereInput {
  const where: Prisma.LlmCallAuditWhereInput = {};
  if (query.userId) where.userId = query.userId;
  if (query.status) where.status = query.status;
  if (query.model) where.model = query.model;
  const createdAt = createdAtRange(query.from, query.to);
  if (createdAt) where.createdAt = createdAt;
  return where;
}

/** Default usage window: last 30 days ending today UTC (inclusive). */
export function resolveUsageRange(query: UsageDailyQuery): { from: string; to: string } {
  const to = query.to ?? utcTodayIso();
  const from = query.from ?? addUtcDaysIso(to, -29);
  return { from, to };
}

export function utcTodayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addUtcDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split("-").map(Number);
  const y = parts[0] ?? 0;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function eachUtcDay(from: string, to: string): string[] {
  const days: string[] = [];
  let cursor = from;
  while (cursor <= to) {
    days.push(cursor);
    cursor = addUtcDaysIso(cursor, 1);
  }
  return days;
}

/** Fill missing calendar days with zeros between from and to inclusive. */
export function zeroFillUsageDays(
  from: string,
  to: string,
  rows: Array<Omit<UsageDailyRow, "day"> & { day: string }>,
): UsageDailyRow[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return eachUtcDay(from, to).map((day) => {
    const found = byDay.get(day);
    return (
      found ?? {
        day,
        requests: 0,
        promptTokens: 0,
        completionTokens: 0,
        costEstimate: 0,
        toolCalls: 0,
        errors: 0,
      }
    );
  });
}
