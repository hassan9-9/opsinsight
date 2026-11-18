import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Kpis } from "@opsinsight/shared";

import { AI_UNAVAILABLE_NARRATIVE } from "./reports.constants";
import { ReportsProcessor, sanitizeReportError } from "./reports.processor";

const sampleKpis: Kpis = {
  weekStart: "2025-12-22",
  weekEnd: "2025-12-28",
  previousWeekStart: "2025-12-15",
  previousWeekEnd: "2025-12-21",
  headline: {
    netSales: 10,
    quantity: 1,
    averageTicket: 10,
    previousNetSales: 5,
    wowNetSalesChange: 5,
    wowNetSalesPct: 100,
  },
  daily: [],
  topSellers: [],
  decliningProducts: [],
  categories: [],
  lowStock: [],
};

describe("ReportsProcessor", () => {
  const prisma = {
    report: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  };
  const tools = { execute: vi.fn() };
  const ai = {
    isConfigured: vi.fn(),
    generateText: vi.fn(),
  };
  const config = {
    get: vi.fn((key: string) => {
      const values: Record<string, unknown> = {
        AI_MODEL: "gpt-4o-mini",
        REPORTS_NARRATIVE_MAX_TOKENS: 600,
      };
      return values[key];
    }),
  };
  const logger = { warn: vi.fn(), log: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exits early when the report is already DONE for this jobId", async () => {
    prisma.report.findUnique.mockResolvedValue({
      id: "r1",
      status: "DONE",
      jobId: "r1",
      dataset: { name: "Demo" },
    });
    const processor = new ReportsProcessor(
      prisma as never,
      tools as never,
      ai as never,
      config as never,
      logger as never,
    );
    await processor.process({ id: "r1", data: { reportId: "r1" } } as never);
    expect(tools.execute).not.toHaveBeenCalled();
    expect(prisma.report.update).not.toHaveBeenCalled();
  });

  it("sets FAILED and rethrows on tool failure", async () => {
    prisma.report.findUnique.mockResolvedValue({
      id: "r1",
      status: "QUEUED",
      jobId: "r1",
      weekStart: new Date(Date.UTC(2025, 11, 22)),
      datasetId: "ds-1",
      requestedById: "u1",
      dataset: { name: "Demo" },
    });
    prisma.report.update.mockResolvedValue({});
    tools.execute.mockRejectedValue(new Error("tool blew up"));
    ai.isConfigured.mockReturnValue(false);

    const processor = new ReportsProcessor(
      prisma as never,
      tools as never,
      ai as never,
      config as never,
      logger as never,
    );

    await expect(
      processor.process({ id: "r1", data: { reportId: "r1" } } as never),
    ).rejects.toThrow(/tool blew up/);

    const failedUpdate = prisma.report.update.mock.calls.find((call) => {
      const arg = call[0] as { data?: { status?: string; error?: string } };
      return arg.data?.status === "FAILED";
    });
    expect(failedUpdate).toBeTruthy();
    expect((failedUpdate?.[0] as { data: { error: string } }).data.error).toBe("tool blew up");
  });

  it("completes with the AI-unavailable narrative when no API key", async () => {
    prisma.report.findUnique.mockResolvedValue({
      id: "r1",
      status: "QUEUED",
      jobId: "r1",
      weekStart: new Date(Date.UTC(2025, 11, 22)),
      datasetId: "ds-1",
      requestedById: "u1",
      dataset: { name: "Demo" },
    });
    prisma.report.update.mockResolvedValue({});
    ai.isConfigured.mockReturnValue(false);
    tools.execute.mockResolvedValue({
      columns: [],
      rows: [{ bucket: "2025-12-22", netRevenue: 10, quantity: 1 }],
      meta: {
        period: null,
        storeScope: "all",
        rowCount: 1,
        truncated: false,
        durationMs: 1,
      },
    });

    const processor = new ReportsProcessor(
      prisma as never,
      tools as never,
      ai as never,
      config as never,
      logger as never,
    );

    await processor.process({ id: "r1", data: { reportId: "r1" } } as never);

    const doneCall = prisma.report.update.mock.calls.find(
      (call) => (call[0] as { data?: { status?: string } }).data?.status === "DONE",
    );
    expect(doneCall).toBeTruthy();
    const contentMd = (doneCall?.[0] as { data: { contentMd: string } }).data.contentMd;
    expect(contentMd).toContain(AI_UNAVAILABLE_NARRATIVE);
    expect(ai.generateText).not.toHaveBeenCalled();
    void sampleKpis;
  });
});

describe("sanitizeReportError", () => {
  it("truncates long messages", () => {
    expect(sanitizeReportError(new Error("x".repeat(300))).length).toBeLessThanOrEqual(240);
  });
});
