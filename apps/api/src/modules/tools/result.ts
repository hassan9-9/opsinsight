import type { PeriodRange, ToolColumn, ToolResult, ToolResultMeta } from "@opsinsight/shared";

export type BuiltQueryResult = {
  columns: ToolColumn[];
  rows: Array<Record<string, unknown>>;
  period: PeriodRange | null;
  storeScope: "all" | "filtered";
  durationMs: number;
  /** How many rows were requested from SQL (after the tool's own limit). */
  fetchLimit: number;
};

/**
 * Apply the response row cap. SQL is asked for fetchLimit+1 so truncation is detectable
 * without a second count query.
 */
export function shapeToolResult(input: BuiltQueryResult): ToolResult {
  const truncated = input.rows.length > input.fetchLimit;
  const rows = truncated ? input.rows.slice(0, input.fetchLimit) : input.rows;
  const meta: ToolResultMeta = {
    period: input.period,
    storeScope: input.storeScope,
    rowCount: rows.length,
    truncated,
    durationMs: input.durationMs,
  };
  return { columns: input.columns, rows, meta };
}

export function clampLimit(
  requested: number | undefined,
  defaults: { defaultLimit: number; maxLimit: number },
): number {
  const value = requested ?? defaults.defaultLimit;
  return Math.min(Math.max(1, value), defaults.maxLimit);
}

export function cellString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "object" && value !== null && "toFixed" in value) {
    return (value as { toFixed(digits: number): string }).toFixed(4);
  }
  if (typeof value === "object" && value !== null && "toString" in value) {
    const text = (value as { toString(): string }).toString();
    if (text !== "[object Object]") return text;
  }
  return "";
}

export function cellNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  if (typeof value === "object" && value !== null && "toString" in value) {
    return Number((value as { toString(): string }).toString());
  }
  return Number(value);
}
