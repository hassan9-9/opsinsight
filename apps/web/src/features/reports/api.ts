import type { ReportSummary } from "@opsinsight/shared";

import { apiFetch } from "@/lib/api";

export async function fetchReports(): Promise<ReportSummary[]> {
  return apiFetch<ReportSummary[]>("/reports");
}
