"use client";

import type { ChartSpec, MessagePart } from "@opsinsight/shared";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatMoney, formatQuantity, getFormatConfig } from "@/lib/format";

import { chartDataFromParts, type ChartSeriesRow } from "../chart-data";

type ToolChartProps = {
  callId: string;
  parts: MessagePart[];
};

export function ToolChart({ callId, parts }: ToolChartProps) {
  const joined = chartDataFromParts(callId, parts);
  if (!joined) return null;

  return <ToolChartView spec={joined.spec} rows={joined.rows} />;
}

export function ToolChartView({ spec, rows }: { spec: ChartSpec; rows: ChartSeriesRow[] }) {
  const config = getFormatConfig();
  const tickFormatter = (value: number) => {
    if (spec.unit === "currency") return formatMoney(value, config);
    if (spec.unit === "quantity") return formatQuantity(value, config);
    return formatQuantity(value, config);
  };

  const Chart = spec.type === "line" ? LineChart : BarChart;

  return (
    <div className="h-64 w-full rounded-xl border border-border p-3" data-testid="tool-chart">
      <p className="mb-2 text-sm font-medium">{spec.title}</p>
      <ResponsiveContainer width="100%" height="90%">
        <Chart data={rows} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
          <XAxis dataKey={spec.xKey} tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={tickFormatter} width={72} />
          <Tooltip
            formatter={(value) => {
              const n = typeof value === "number" ? value : Number(value);
              if (!Number.isFinite(n)) return String(value ?? "");
              return tickFormatter(n);
            }}
          />
          <Legend />
          {spec.yKeys.map((key) =>
            spec.type === "line" ? (
              <Line key={key} type="monotone" dataKey={key} stroke="currentColor" dot={false} />
            ) : (
              <Bar key={key} dataKey={key} fill="currentColor" className="fill-foreground/80" />
            ),
          )}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}
