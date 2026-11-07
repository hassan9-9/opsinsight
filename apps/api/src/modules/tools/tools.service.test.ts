import { describe, expect, it, vi } from "vitest";

import { AppException } from "../../common/errors/app.exception";
import { clampLimit, shapeToolResult } from "./result";
import { sanitizeToolError, ToolsService } from "./tools.service";

describe("row cap and truncation", () => {
  it("clamps a requested limit to the configured max", () => {
    expect(clampLimit(10, { defaultLimit: 50, maxLimit: 200 })).toBe(10);
    expect(clampLimit(undefined, { defaultLimit: 50, maxLimit: 200 })).toBe(50);
    expect(clampLimit(999, { defaultLimit: 50, maxLimit: 200 })).toBe(200);
  });

  it("marks truncated when more rows than fetchLimit are returned", () => {
    const result = shapeToolResult({
      columns: [{ key: "n", label: "N", type: "number" }],
      rows: [{ n: 1 }, { n: 2 }, { n: 3 }],
      period: { from: "2025-01-01", to: "2025-01-31" },
      storeScope: "all",
      durationMs: 12,
      fetchLimit: 2,
    });
    expect(result.rows).toHaveLength(2);
    expect(result.meta.truncated).toBe(true);
    expect(result.meta.rowCount).toBe(2);
  });
});

describe("ToolsService audit outcomes", () => {
  const tool = {
    name: "topSellers",
    description: "test",
    argsSchema: {
      safeParse: vi.fn(),
    },
    execute: vi.fn(),
  };

  function buildService(overrides?: {
    tool?: typeof tool | undefined;
    dataset?: { id: string; status: string; dateFrom: Date; dateTo: Date } | null;
  }) {
    const audit = { recordToolCall: vi.fn().mockResolvedValue(undefined) };
    const registry = {
      get: vi.fn().mockReturnValue(overrides && "tool" in overrides ? overrides.tool : tool),
    };
    const prisma = {
      dataset: {
        findFirst: vi.fn().mockResolvedValue(
          overrides?.dataset === null
            ? null
            : (overrides?.dataset ?? {
                id: "00000000-0000-4000-8000-000000000001",
                status: "READY",
                dateFrom: new Date("2025-01-01T00:00:00.000Z"),
                dateTo: new Date("2025-12-31T00:00:00.000Z"),
              }),
        ),
      },
    };
    const config = {
      get: (key: string) => {
        if (key === "TOOL_ROW_LIMIT_DEFAULT") return 50;
        if (key === "TOOL_ROW_LIMIT_MAX") return 200;
        return undefined;
      },
    };
    const service = new ToolsService(
      registry as never,
      audit as never,
      prisma as never,
      config as never,
    );
    return { service, audit, tool };
  }

  it("audits INVALID_ARGS and throws when the schema rejects the body", async () => {
    const { service, audit, tool: active } = buildService();
    active.argsSchema.safeParse.mockReturnValue({
      success: false,
      error: { issues: [{ message: "bad" }] },
    });

    await expect(
      service.execute({
        name: "topSellers",
        rawArgs: { period: "nope" },
        userId: "user-1",
        datasetId: "00000000-0000-4000-8000-000000000001",
        correlationId: "cid",
        source: "debug",
      }),
    ).rejects.toBeInstanceOf(AppException);

    expect(audit.recordToolCall).toHaveBeenCalledWith(
      expect.objectContaining({ status: "INVALID_ARGS", toolName: "topSellers", rowCount: 0 }),
    );
  });

  it("audits OK with the result row count on success", async () => {
    const { service, audit, tool: active } = buildService();
    active.argsSchema.safeParse.mockReturnValue({
      success: true,
      data: { period: "last_month", metric: "netRevenue" },
    });
    active.execute.mockResolvedValue({
      columns: [],
      rows: [{ a: 1 }],
      meta: {
        period: { from: "2025-11-01", to: "2025-11-30" },
        storeScope: "all",
        rowCount: 1,
        truncated: false,
        durationMs: 5,
      },
    });

    const result = await service.execute({
      name: "topSellers",
      rawArgs: { period: "last_month" },
      userId: "user-1",
      datasetId: "00000000-0000-4000-8000-000000000001",
      correlationId: "cid",
      source: "debug",
    });

    expect(result.meta.rowCount).toBe(1);
    expect(audit.recordToolCall).toHaveBeenCalledWith(
      expect.objectContaining({ status: "OK", rowCount: 1, durationMs: 5 }),
    );
  });

  it("audits ERROR with a sanitized message when execute throws", async () => {
    const { service, audit, tool: active } = buildService();
    active.argsSchema.safeParse.mockReturnValue({ success: true, data: {} });
    active.execute.mockRejectedValue(new Error('relation "secret" does not exist'));

    await expect(
      service.execute({
        name: "topSellers",
        rawArgs: {},
        userId: "user-1",
        datasetId: "00000000-0000-4000-8000-000000000001",
        correlationId: "cid",
        source: "debug",
      }),
    ).rejects.toBeInstanceOf(AppException);

    expect(audit.recordToolCall).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "ERROR",
        error: 'relation "secret" does not exist',
      }),
    );
  });

  it("rejects an unknown tool without writing an audit row", async () => {
    const { service, audit } = buildService({ tool: undefined });
    await expect(
      service.execute({
        name: "inventNumbers",
        rawArgs: {},
        userId: "user-1",
        datasetId: "00000000-0000-4000-8000-000000000001",
        correlationId: "cid",
        source: "debug",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(audit.recordToolCall).not.toHaveBeenCalled();
  });
});

describe("sanitizeToolError", () => {
  it("truncates long messages and collapses whitespace", () => {
    expect(sanitizeToolError(new Error("  a   b  "))).toBe("a b");
    expect(sanitizeToolError(new Error("x".repeat(300))).length).toBe(240);
  });
});
