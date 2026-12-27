import type { Kpis, ReportDetail, ReportSummary } from "@opsinsight/shared";
import { kpisSchema } from "@opsinsight/shared";

import { formatDbDate } from "../../common/dates";

type ReportRow = {
  id: string;
  datasetId: string;
  weekStart: Date;
  status: "QUEUED" | "RUNNING" | "DONE" | "FAILED";
  jobId: string | null;
  error: string | null;
  createdAt: Date;
  finishedAt: Date | null;
  contentMd?: string | null;
  kpis?: unknown;
  dataset?: { name: string } | null;
};

export function toReportSummary(row: ReportRow): ReportSummary {
  return {
    id: row.id,
    datasetId: row.datasetId,
    datasetName: row.dataset?.name,
    weekStart: formatDbDate(row.weekStart),
    status: row.status,
    jobId: row.jobId,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
  };
}

export function toReportDetail(row: ReportRow): ReportDetail {
  return {
    ...toReportSummary(row),
    kpis: parseKpis(row.kpis),
    contentMd: row.contentMd ?? null,
  };
}

function parseKpis(value: unknown): Kpis | null {
  if (value == null) return null;
  const parsed = kpisSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
