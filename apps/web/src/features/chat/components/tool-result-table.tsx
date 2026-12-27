"use client";

import type { ToolResult } from "@opsinsight/shared";

import {
  DataTable,
  DateRangeText,
  Money,
  Quantity,
  type DataTableColumn,
} from "@/components/shared";

import { columnFormatKind } from "../column-format";

type ToolResultTableProps = {
  result: ToolResult;
};

export function ToolResultTable({ result }: ToolResultTableProps) {
  const columns: DataTableColumn<Record<string, unknown>>[] = result.columns.map((column) => ({
    id: column.key,
    header: column.label,
    cell: (row) => {
      const value = row[column.key];
      const kind = columnFormatKind(column);
      if (kind === "money" && typeof value === "number") {
        return <Money value={value} />;
      }
      if (kind === "quantity" && typeof value === "number") {
        return <Quantity value={value} />;
      }
      if (value == null) return "—";
      return String(value);
    },
  }));

  const showing = result.rows.length;
  const total = result.meta.rowCount;

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {result.meta.period ? (
          <>
            Period <DateRangeText period={result.meta.period} /> ·{" "}
          </>
        ) : null}
        Stores: {result.meta.storeScope}
        {result.meta.truncated ? ` · showing ${showing} of more` : ` · ${showing} row(s)`}
        {result.meta.truncated && total > showing ? ` (${total} reported)` : null}
      </p>
      <DataTable
        columns={columns}
        rows={result.rows.map((row, index) => ({ ...row, __rowIndex: index }))}
        getRowId={(row) => String(row.__rowIndex)}
        emptyTitle="No rows"
      />
    </div>
  );
}
