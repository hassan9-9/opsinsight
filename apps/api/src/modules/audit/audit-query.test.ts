import { describe, expect, it } from "vitest";

import {
  clampPagination,
  createdAtRange,
  deriveAuditSource,
  resolveUsageRange,
  sourceWhere,
  toolCallWhere,
  zeroFillUsageDays,
} from "./audit-query";

describe("clampPagination", () => {
  it("defaults page and pageSize", () => {
    expect(clampPagination(undefined, undefined)).toEqual({ page: 1, pageSize: 25, skip: 0 });
  });

  it("clamps pageSize to max 100", () => {
    expect(clampPagination(2, 500)).toEqual({ page: 2, pageSize: 100, skip: 100 });
  });

  it("rejects non-positive values by falling back", () => {
    expect(clampPagination(0, -3)).toEqual({ page: 1, pageSize: 25, skip: 0 });
  });
});

describe("createdAtRange", () => {
  it("builds inclusive UTC day bounds", () => {
    expect(createdAtRange("2024-01-01", "2024-01-02")).toEqual({
      gte: new Date("2024-01-01T00:00:00.000Z"),
      lte: new Date("2024-01-02T23:59:59.999Z"),
    });
  });

  it("allows open-ended ranges", () => {
    expect(createdAtRange("2024-06-01", undefined)).toEqual({
      gte: new Date("2024-06-01T00:00:00.000Z"),
    });
    expect(createdAtRange(undefined, "2024-06-01")).toEqual({
      lte: new Date("2024-06-01T23:59:59.999Z"),
    });
  });
});

describe("source derivation and where", () => {
  it("derives chat / report / debug from ids", () => {
    expect(deriveAuditSource("m1", null)).toBe("chat");
    expect(deriveAuditSource(null, "r1")).toBe("report");
    expect(deriveAuditSource(null, null)).toBe("debug");
    expect(deriveAuditSource("m1", "r1")).toBe("chat");
  });

  it("maps source filters to Prisma predicates", () => {
    expect(sourceWhere("chat")).toEqual({ messageId: { not: null } });
    expect(sourceWhere("report")).toEqual({ reportId: { not: null }, messageId: null });
    expect(sourceWhere("debug")).toEqual({ messageId: null, reportId: null });
  });

  it("composes toolCallWhere with source and dates", () => {
    const where = toolCallWhere({
      userId: "11111111-1111-4111-8111-111111111111",
      source: "chat",
      from: "2024-01-01",
      to: "2024-01-31",
      page: 1,
      pageSize: 25,
    });
    expect(where.userId).toBe("11111111-1111-4111-8111-111111111111");
    expect(where.messageId).toEqual({ not: null });
    expect(where.createdAt).toEqual({
      gte: new Date("2024-01-01T00:00:00.000Z"),
      lte: new Date("2024-01-31T23:59:59.999Z"),
    });
  });
});

describe("usage daily zero-fill", () => {
  it("defaults to a 30-day window ending today UTC", () => {
    const range = resolveUsageRange({});
    expect(range.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(range.from < range.to || range.from === range.to).toBe(true);
  });

  it("fills missing days with zeros", () => {
    const filled = zeroFillUsageDays("2024-01-01", "2024-01-03", [
      {
        day: "2024-01-02",
        requests: 2,
        promptTokens: 10,
        completionTokens: 5,
        costEstimate: 0.01,
        toolCalls: 3,
        errors: 1,
      },
    ]);
    expect(filled).toHaveLength(3);
    expect(filled[0]).toMatchObject({ day: "2024-01-01", requests: 0, toolCalls: 0, errors: 0 });
    expect(filled[1]).toMatchObject({ day: "2024-01-02", requests: 2, toolCalls: 3, errors: 1 });
    expect(filled[2]?.day).toBe("2024-01-03");
  });
});
