import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportsService } from "./reports.service";

describe("ReportsService create upsert / dedupe", () => {
  const queue = {
    getJob: vi.fn(),
    add: vi.fn(),
  };
  const datasets = {
    active: vi.fn(),
  };
  const prisma = {
    report: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    datasets.active.mockResolvedValue({
      dataset: {
        id: "ds-1",
        name: "Demo",
        dateTo: "2025-12-31",
        status: "READY",
      },
    });
    queue.getJob.mockResolvedValue(null);
    queue.add.mockResolvedValue({});
  });

  it("returns an existing DONE report when regenerate is not set", async () => {
    prisma.report.findUnique.mockResolvedValue({
      id: "r1",
      datasetId: "ds-1",
      weekStart: new Date(Date.UTC(2025, 11, 22)),
      status: "DONE",
      jobId: "r1",
      error: null,
      createdAt: new Date(),
      finishedAt: new Date(),
      dataset: { name: "Demo" },
    });
    const service = new ReportsService(prisma as never, datasets as never, queue as never);
    const result = await service.create({ userId: "u1" });
    expect(result.id).toBe("r1");
    expect(result.status).toBe("DONE");
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("suggestedWeek returns defaultWeekStart for the active dataset", async () => {
    const service = new ReportsService(prisma as never, datasets as never, queue as never);
    const result = await service.suggestedWeek("u1");
    expect(result).toEqual({
      weekStart: "2025-12-22",
      datasetId: "ds-1",
      datasetName: "Demo",
      dateTo: "2025-12-31",
    });
  });

  it("re-queues a FAILED report", async () => {
    prisma.report.findUnique.mockResolvedValue({
      id: "r2",
      datasetId: "ds-1",
      weekStart: new Date(Date.UTC(2025, 11, 22)),
      status: "FAILED",
      jobId: "r2",
      error: "boom",
      createdAt: new Date(),
      finishedAt: new Date(),
      dataset: { name: "Demo" },
    });
    prisma.report.update.mockResolvedValue({
      id: "r2",
      datasetId: "ds-1",
      weekStart: new Date(Date.UTC(2025, 11, 22)),
      status: "QUEUED",
      jobId: "r2",
      error: null,
      createdAt: new Date(),
      finishedAt: null,
      dataset: { name: "Demo" },
    });
    const service = new ReportsService(prisma as never, datasets as never, queue as never);
    const result = await service.create({ userId: "u1" });
    expect(result.status).toBe("QUEUED");
    expect(queue.add).toHaveBeenCalledWith("generate", { reportId: "r2" }, { jobId: "r2" });
  });
});
