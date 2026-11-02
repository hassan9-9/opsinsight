import type { DatasetSummary, ImportRunResponse, RowCounts } from "@opsinsight/shared";
import { rejectedSampleSchema, rowCountsSchema } from "@opsinsight/shared";

import { formatDbDate } from "../../common/dates";

export type DatasetRow = {
  id: string;
  name: string;
  source: DatasetSummary["source"];
  status: DatasetSummary["status"];
  rowCounts: unknown;
  dateFrom: Date | null;
  dateTo: Date | null;
  createdAt: Date;
};

export type ImportRunRow = {
  id: string;
  fileType: ImportRunResponse["fileType"];
  status: ImportRunResponse["status"];
  accepted: number;
  rejected: number;
  rejectedSamples: unknown;
  error: string | null;
  startedAt: Date;
  finishedAt: Date | null;
};

export function toDatasetSummary(row: DatasetRow): DatasetSummary {
  return {
    id: row.id,
    name: row.name,
    source: row.source,
    status: row.status,
    rowCounts: readRowCounts(row.rowCounts),
    dateFrom: row.dateFrom ? formatDbDate(row.dateFrom) : null,
    dateTo: row.dateTo ? formatDbDate(row.dateTo) : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toImportRun(row: ImportRunRow): ImportRunResponse {
  const samples = rejectedSampleSchema.array().safeParse(row.rejectedSamples);
  return {
    id: row.id,
    fileType: row.fileType,
    status: row.status,
    accepted: row.accepted,
    rejected: row.rejected,
    rejectedSamples: samples.success ? samples.data : [],
    error: row.error,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
  };
}

export function decimalText(value: { toFixed(digits: number): string }): string {
  return value.toFixed(4);
}

function readRowCounts(value: unknown): RowCounts | null {
  const parsed = rowCountsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
