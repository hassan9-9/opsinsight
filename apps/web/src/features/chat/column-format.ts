import type { ToolColumn } from "@opsinsight/shared";

export type ColumnFormatKind = "money" | "quantity" | "plain";

/** Choose Money / Quantity / plain for a tool_result number column. */
export function columnFormatKind(column: ToolColumn): ColumnFormatKind {
  if (column.type !== "number") return "plain";
  const key = column.key.toLowerCase();
  if (key.includes("revenue") || key.includes("amount") || key.includes("sales")) {
    return "money";
  }
  if (key.includes("quantity")) {
    return "quantity";
  }
  return "plain";
}
