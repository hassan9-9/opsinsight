import type {
  AuditFiltersResponse,
  LlmCallAuditQuery,
  LlmCallAuditRow,
  ToolCallAuditQuery,
  ToolCallAuditRow,
  UsageDailyQuery,
  UsageDailyRow,
} from "@opsinsight/shared";

import { apiFetch, apiFetchWithMeta } from "@/lib/api";

function toSearch(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export async function fetchToolCalls(query: ToolCallAuditQuery) {
  return apiFetchWithMeta<ToolCallAuditRow[]>(`/audit/tool-calls${toSearch(query)}`);
}

export async function fetchLlmCalls(query: LlmCallAuditQuery) {
  return apiFetchWithMeta<LlmCallAuditRow[]>(`/audit/llm-calls${toSearch(query)}`);
}

export async function fetchUsageDaily(query: UsageDailyQuery = {}) {
  return apiFetch<UsageDailyRow[]>(`/audit/usage/daily${toSearch(query)}`);
}

export async function fetchAuditFilters(): Promise<AuditFiltersResponse> {
  return apiFetch<AuditFiltersResponse>("/audit/filters");
}
