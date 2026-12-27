import type {
  CreateReportRequest,
  ReportDetail,
  ReportSummary,
  SuggestedWeekResponse,
} from "@opsinsight/shared";

import { apiFetch } from "@/lib/api";

export async function fetchReports(): Promise<ReportSummary[]> {
  return apiFetch<ReportSummary[]>("/reports");
}

export async function fetchReport(id: string): Promise<ReportDetail> {
  return apiFetch<ReportDetail>(`/reports/${id}`);
}

export async function fetchSuggestedWeek(): Promise<SuggestedWeekResponse> {
  return apiFetch<SuggestedWeekResponse>("/reports/suggested-week");
}

export async function createReport(body: CreateReportRequest): Promise<ReportSummary> {
  return apiFetch<ReportSummary>("/reports", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function retryReport(id: string): Promise<ReportSummary> {
  return apiFetch<ReportSummary>(`/reports/${id}/retry`, { method: "POST" });
}

export async function downloadReport(id: string): Promise<void> {
  const response = await apiFetch<Response>(`/reports/${id}/download`, {
    parseEnvelope: false,
    headers: { Accept: "text/markdown" },
  });
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition");
  const match = disposition?.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] ?? `report-${id}.md`;

  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function reportsNeedPolling(reports: ReportSummary[] | undefined): boolean {
  return Boolean(
    reports?.some((report) => report.status === "QUEUED" || report.status === "RUNNING"),
  );
}

export function reportNeedsPolling(report: ReportDetail | undefined): boolean {
  return report?.status === "QUEUED" || report?.status === "RUNNING";
}
