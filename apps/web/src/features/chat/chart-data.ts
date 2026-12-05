import type { ChartSpec, MessagePart, ToolResult } from "@opsinsight/shared";

export type ChartSeriesRow = Record<string, string | number | null>;

/**
 * Join a chart part to the tool_result with the same callId.
 * Returns null when the matching OK result is missing.
 */
export function chartDataFromParts(
  callId: string,
  parts: MessagePart[],
): { spec: ChartSpec; rows: ChartSeriesRow[] } | null {
  const chartPart = parts.find(
    (part): part is Extract<MessagePart, { type: "chart" }> =>
      part.type === "chart" && part.callId === callId,
  );
  if (!chartPart) return null;

  const resultPart = parts.find(
    (part): part is Extract<MessagePart, { type: "tool_result" }> =>
      part.type === "tool_result" && part.callId === callId && part.status === "OK",
  );
  if (!resultPart?.result) return null;

  return {
    spec: chartPart.spec,
    rows: toolResultToChartRows(resultPart.result, chartPart.spec),
  };
}

export function toolResultToChartRows(result: ToolResult, spec: ChartSpec): ChartSeriesRow[] {
  return result.rows.map((row) => {
    const out: ChartSeriesRow = {
      [spec.xKey]: coerceAxisValue(row[spec.xKey]),
    };
    for (const key of spec.yKeys) {
      out[key] = coerceNumber(row[key]);
    }
    return out;
  });
}

function coerceAxisValue(value: unknown): string | number | null {
  if (value == null) return null;
  if (typeof value === "number" || typeof value === "string") return value;
  return String(value);
}

function coerceNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
