import {
  llmCallAuditQuerySchema,
  toolCallAuditQuerySchema,
  usageDailyQuerySchema,
  type LlmCallAuditQuery,
  type ToolCallAuditQuery,
  type UsageDailyQuery,
} from "@opsinsight/shared";

export type ActivityTab = "tools" | "models" | "usage";

export function parseActivityTab(value: string | null): ActivityTab {
  if (value === "models" || value === "usage") return value;
  return "tools";
}

export function toolFiltersFromSearchParams(params: URLSearchParams): ToolCallAuditQuery {
  const raw = {
    userId: emptyToUndefined(params.get("userId")),
    datasetId: emptyToUndefined(params.get("datasetId")),
    toolName: emptyToUndefined(params.get("toolName")),
    status: emptyToUndefined(params.get("status")),
    source: emptyToUndefined(params.get("source")),
    from: emptyToUndefined(params.get("from")),
    to: emptyToUndefined(params.get("to")),
    page: params.get("page") ?? undefined,
    pageSize: params.get("pageSize") ?? undefined,
  };
  return toolCallAuditQuerySchema.parse(raw);
}

export function toolFiltersToSearchParams(filters: ToolCallAuditQuery): URLSearchParams {
  return objectToSearchParams({
    tab: "tools",
    userId: filters.userId,
    datasetId: filters.datasetId,
    toolName: filters.toolName,
    status: filters.status,
    source: filters.source,
    from: filters.from,
    to: filters.to,
    page: filters.page === 1 ? undefined : filters.page,
    pageSize: filters.pageSize === 25 ? undefined : filters.pageSize,
  });
}

export function llmFiltersFromSearchParams(params: URLSearchParams): LlmCallAuditQuery {
  const raw = {
    userId: emptyToUndefined(params.get("userId")),
    status: emptyToUndefined(params.get("status")),
    model: emptyToUndefined(params.get("model")),
    from: emptyToUndefined(params.get("from")),
    to: emptyToUndefined(params.get("to")),
    page: params.get("page") ?? undefined,
    pageSize: params.get("pageSize") ?? undefined,
  };
  return llmCallAuditQuerySchema.parse(raw);
}

export function llmFiltersToSearchParams(filters: LlmCallAuditQuery): URLSearchParams {
  return objectToSearchParams({
    tab: "models",
    userId: filters.userId,
    status: filters.status,
    model: filters.model,
    from: filters.from,
    to: filters.to,
    page: filters.page === 1 ? undefined : filters.page,
    pageSize: filters.pageSize === 25 ? undefined : filters.pageSize,
  });
}

export function usageFiltersFromSearchParams(params: URLSearchParams): UsageDailyQuery {
  return usageDailyQuerySchema.parse({
    from: emptyToUndefined(params.get("from")),
    to: emptyToUndefined(params.get("to")),
  });
}

export function usageFiltersToSearchParams(filters: UsageDailyQuery): URLSearchParams {
  return objectToSearchParams({
    tab: "usage",
    from: filters.from,
    to: filters.to,
  });
}

function emptyToUndefined(value: string | null): string | undefined {
  if (value == null || value === "") return undefined;
  return value;
}

function objectToSearchParams(
  values: Record<string, string | number | undefined>,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === "") continue;
    params.set(key, String(value));
  }
  return params;
}
