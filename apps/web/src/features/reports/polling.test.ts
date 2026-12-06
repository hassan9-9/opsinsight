import { describe, expect, it } from "vitest";

import type { ReportDetail, ReportSummary } from "@opsinsight/shared";

import { reportNeedsPolling, reportsNeedPolling } from "./api";

const baseSummary: ReportSummary = {
  id: "11111111-1111-4111-8111-111111111111",
  datasetId: "22222222-2222-4222-8222-222222222222",
  weekStart: "2024-01-01",
  status: "DONE",
  jobId: null,
  error: null,
  createdAt: "2024-01-01T00:00:00.000Z",
  finishedAt: "2024-01-01T00:01:00.000Z",
};

describe("reports polling helpers", () => {
  it("polls the list only while any row is QUEUED or RUNNING", () => {
    expect(reportsNeedPolling([{ ...baseSummary, status: "DONE" }])).toBe(false);
    expect(reportsNeedPolling([{ ...baseSummary, status: "FAILED" }])).toBe(false);
    expect(reportsNeedPolling([{ ...baseSummary, status: "QUEUED" }])).toBe(true);
    expect(reportsNeedPolling([{ ...baseSummary, status: "RUNNING" }])).toBe(true);
    expect(reportsNeedPolling(undefined)).toBe(false);
  });

  it("polls detail only while QUEUED or RUNNING", () => {
    const detail = { ...baseSummary, kpis: null, contentMd: null } satisfies ReportDetail;
    expect(reportNeedsPolling({ ...detail, status: "DONE" })).toBe(false);
    expect(reportNeedsPolling({ ...detail, status: "QUEUED" })).toBe(true);
    expect(reportNeedsPolling(undefined)).toBe(false);
  });
});
