"use client";

import type { LlmCallAuditRow, ToolCallAuditRow, UsageDailyRow } from "@opsinsight/shared";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Section,
  StatusBadge,
  type DataTableColumn,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/features/auth/auth-provider";
import { isApiError } from "@/lib/api";
import { formatMoney, getFormatConfig } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

import { fetchAuditFilters, fetchLlmCalls, fetchToolCalls, fetchUsageDaily } from "./api";
import {
  llmFiltersFromSearchParams,
  llmFiltersToSearchParams,
  parseActivityTab,
  toolFiltersFromSearchParams,
  toolFiltersToSearchParams,
  usageFiltersFromSearchParams,
  usageFiltersToSearchParams,
  type ActivityTab,
} from "./filters";

export function ActivityPage() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = parseActivityTab(searchParams.get("tab"));

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title="Activity" description="Admin only." />
        <EmptyState
          title="Admin access required"
          description="Sign in as an ADMIN to view audit activity."
        />
      </div>
    );
  }

  function setTab(next: ActivityTab) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Activity"
        description="Tool calls, model calls, and daily usage for OpsInsight."
      />

      <div role="tablist" aria-label="Activity sections" className="flex flex-wrap gap-2">
        {(
          [
            ["tools", "Tool calls"],
            ["models", "Model calls"],
            ["usage", "Usage"],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            variant={tab === id ? "default" : "outline"}
            size="sm"
            onClick={() => setTab(id)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "tools" ? <ToolCallsPanel /> : null}
      {tab === "models" ? <ModelCallsPanel /> : null}
      {tab === "usage" ? <UsagePanel /> : null}
    </div>
  );
}

function ToolCallsPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = useMemo(
    () => toolFiltersFromSearchParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );
  const [expanded, setExpanded] = useState<string | null>(null);

  const filtersQuery = useQuery({
    queryKey: [...queryKeys.audit.all, "filters"] as const,
    queryFn: fetchAuditFilters,
  });

  const listQuery = useQuery({
    queryKey: queryKeys.audit.toolCalls(filters),
    queryFn: () => fetchToolCalls(filters),
  });

  function updateFilters(next: typeof filters) {
    router.replace(`${pathname}?${toolFiltersToSearchParams(next).toString()}`);
  }

  const columns: DataTableColumn<ToolCallAuditRow>[] = [
    {
      id: "created",
      header: "When",
      cell: (row) => new Date(row.createdAt).toLocaleString(),
    },
    { id: "user", header: "User", cell: (row) => row.user.email },
    { id: "dataset", header: "Dataset", cell: (row) => row.dataset.name },
    { id: "tool", header: "Tool", cell: (row) => row.toolName },
    {
      id: "status",
      header: "Status",
      cell: (row) => <StatusBadge kind="audit" status={row.status} />,
    },
    { id: "source", header: "Source", cell: (row) => row.source },
    {
      id: "expand",
      header: "",
      cell: (row) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={(event) => {
            event.stopPropagation();
            setExpanded((id) => (id === row.id ? null : row.id));
          }}
        >
          {expanded === row.id ? "Hide" : "Details"}
        </Button>
      ),
    },
  ];

  const rows = listQuery.data?.data ?? [];
  const meta = listQuery.data?.meta;

  return (
    <div className="space-y-4">
      <FilterBar>
        <SelectFilter
          label="User"
          value={filters.userId ?? ""}
          onChange={(userId) => updateFilters({ ...filters, userId: userId || undefined, page: 1 })}
          options={(filtersQuery.data?.users ?? []).map((u) => ({
            value: u.id,
            label: u.email,
          }))}
        />
        <SelectFilter
          label="Dataset"
          value={filters.datasetId ?? ""}
          onChange={(datasetId) =>
            updateFilters({ ...filters, datasetId: datasetId || undefined, page: 1 })
          }
          options={(filtersQuery.data?.datasets ?? []).map((d) => ({
            value: d.id,
            label: d.name,
          }))}
        />
        <SelectFilter
          label="Tool"
          value={filters.toolName ?? ""}
          onChange={(toolName) =>
            updateFilters({ ...filters, toolName: toolName || undefined, page: 1 })
          }
          options={(filtersQuery.data?.toolNames ?? []).map((name) => ({
            value: name,
            label: name,
          }))}
        />
        <SelectFilter
          label="Status"
          value={filters.status ?? ""}
          onChange={(status) =>
            updateFilters({
              ...filters,
              status: (status || undefined) as typeof filters.status,
              page: 1,
            })
          }
          options={["OK", "INVALID_ARGS", "ERROR"].map((value) => ({ value, label: value }))}
        />
        <SelectFilter
          label="Source"
          value={filters.source ?? ""}
          onChange={(source) =>
            updateFilters({
              ...filters,
              source: (source || undefined) as typeof filters.source,
              page: 1,
            })
          }
          options={["chat", "report", "debug"].map((value) => ({ value, label: value }))}
        />
        <DateFilter
          label="From"
          value={filters.from ?? ""}
          onChange={(from) => updateFilters({ ...filters, from: from || undefined, page: 1 })}
        />
        <DateFilter
          label="To"
          value={filters.to ?? ""}
          onChange={(to) => updateFilters({ ...filters, to: to || undefined, page: 1 })}
        />
      </FilterBar>

      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(row) => row.id}
        loading={listQuery.isLoading}
        error={
          listQuery.isError
            ? {
                message: isApiError(listQuery.error)
                  ? listQuery.error.message
                  : "Could not load tool calls",
                correlationId: isApiError(listQuery.error)
                  ? listQuery.error.correlationId
                  : undefined,
              }
            : null
        }
        emptyTitle="No tool calls"
        emptyDescription="Adjust filters or ask a question to generate audit rows."
        onRetry={() => void listQuery.refetch()}
        pagination={
          meta?.page != null && meta.pageSize != null && meta.total != null
            ? {
                page: meta.page,
                pageSize: meta.pageSize,
                total: meta.total,
                onPageChange: (page) => updateFilters({ ...filters, page }),
              }
            : undefined
        }
      />

      {expanded
        ? (() => {
            const row = rows.find((item) => item.id === expanded);
            if (!row) return null;
            return (
              <div className="space-y-2 rounded-xl border border-border p-4 text-sm">
                <p>
                  <span className="font-medium">Correlation:</span> {row.correlationId}
                </p>
                {row.error ? <p className="text-destructive">{row.error}</p> : null}
                <pre className="overflow-x-auto rounded-lg bg-muted/50 p-3 font-mono text-xs">
                  {JSON.stringify(row.args, null, 2)}
                </pre>
                <div className="flex flex-wrap gap-3">
                  {row.threadId ? (
                    <Link className="underline underline-offset-4" href={`/ask/${row.threadId}`}>
                      Open thread
                    </Link>
                  ) : null}
                  {row.reportId ? (
                    <Link
                      className="underline underline-offset-4"
                      href={`/reports/${row.reportId}`}
                    >
                      Open report
                    </Link>
                  ) : null}
                </div>
              </div>
            );
          })()
        : null}
    </div>
  );
}

function ModelCallsPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = useMemo(
    () => llmFiltersFromSearchParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );
  const config = getFormatConfig();

  const filtersQuery = useQuery({
    queryKey: [...queryKeys.audit.all, "filters"] as const,
    queryFn: fetchAuditFilters,
  });

  const listQuery = useQuery({
    queryKey: queryKeys.audit.llmCalls(filters),
    queryFn: () => fetchLlmCalls(filters),
  });

  function updateFilters(next: typeof filters) {
    router.replace(`${pathname}?${llmFiltersToSearchParams(next).toString()}`);
  }

  const columns: DataTableColumn<LlmCallAuditRow>[] = [
    {
      id: "created",
      header: "When",
      cell: (row) => new Date(row.createdAt).toLocaleString(),
    },
    { id: "user", header: "User", cell: (row) => row.user.email },
    { id: "model", header: "Model", cell: (row) => row.model },
    {
      id: "tokens",
      header: "Tokens",
      cell: (row) => `${row.promptTokens} / ${row.completionTokens}`,
    },
    { id: "duration", header: "Duration", cell: (row) => `${row.durationMs} ms` },
    {
      id: "cost",
      header: "Cost",
      cell: (row) =>
        new Intl.NumberFormat(config.locale, {
          style: "currency",
          currency: config.currency,
          minimumFractionDigits: 4,
          maximumFractionDigits: 4,
        }).format(row.costEstimate),
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => <StatusBadge kind="audit" status={row.status} />,
    },
    {
      id: "links",
      header: "Links",
      cell: (row) => (
        <div className="flex flex-wrap gap-2 text-xs">
          {row.threadId ? (
            <Link className="underline underline-offset-4" href={`/ask/${row.threadId}`}>
              Thread
            </Link>
          ) : null}
          {row.reportId ? (
            <Link className="underline underline-offset-4" href={`/reports/${row.reportId}`}>
              Report
            </Link>
          ) : null}
        </div>
      ),
    },
  ];

  const rows = listQuery.data?.data ?? [];
  const meta = listQuery.data?.meta;

  return (
    <div className="space-y-4">
      <FilterBar>
        <SelectFilter
          label="User"
          value={filters.userId ?? ""}
          onChange={(userId) => updateFilters({ ...filters, userId: userId || undefined, page: 1 })}
          options={(filtersQuery.data?.users ?? []).map((u) => ({
            value: u.id,
            label: u.email,
          }))}
        />
        <SelectFilter
          label="Model"
          value={filters.model ?? ""}
          onChange={(model) => updateFilters({ ...filters, model: model || undefined, page: 1 })}
          options={(filtersQuery.data?.models ?? []).map((model) => ({
            value: model,
            label: model,
          }))}
        />
        <SelectFilter
          label="Status"
          value={filters.status ?? ""}
          onChange={(status) =>
            updateFilters({
              ...filters,
              status: (status || undefined) as typeof filters.status,
              page: 1,
            })
          }
          options={["OK", "ERROR"].map((value) => ({ value, label: value }))}
        />
        <DateFilter
          label="From"
          value={filters.from ?? ""}
          onChange={(from) => updateFilters({ ...filters, from: from || undefined, page: 1 })}
        />
        <DateFilter
          label="To"
          value={filters.to ?? ""}
          onChange={(to) => updateFilters({ ...filters, to: to || undefined, page: 1 })}
        />
      </FilterBar>

      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(row) => row.id}
        loading={listQuery.isLoading}
        error={
          listQuery.isError
            ? {
                message: isApiError(listQuery.error)
                  ? listQuery.error.message
                  : "Could not load model calls",
              }
            : null
        }
        emptyTitle="No model calls"
        onRetry={() => void listQuery.refetch()}
        pagination={
          meta?.page != null && meta.pageSize != null && meta.total != null
            ? {
                page: meta.page,
                pageSize: meta.pageSize,
                total: meta.total,
                onPageChange: (page) => updateFilters({ ...filters, page }),
              }
            : undefined
        }
      />
    </div>
  );
}

function UsagePanel() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = useMemo(
    () => usageFiltersFromSearchParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );
  const config = getFormatConfig();

  const usageQuery = useQuery({
    queryKey: [...queryKeys.audit.usageDaily(), filters] as const,
    queryFn: () => fetchUsageDaily(filters),
  });

  function updateFilters(next: typeof filters) {
    router.replace(`${pathname}?${usageFiltersToSearchParams(next).toString()}`);
  }

  if (usageQuery.isLoading) return <LoadingState label="Loading usage…" />;
  if (usageQuery.isError) {
    return (
      <ErrorState
        message={isApiError(usageQuery.error) ? usageQuery.error.message : "Could not load usage"}
        onRetry={() => void usageQuery.refetch()}
      />
    );
  }

  const rows = usageQuery.data ?? [];
  const totals = rows.reduce(
    (acc, row) => ({
      requests: acc.requests + row.requests,
      promptTokens: acc.promptTokens + row.promptTokens,
      completionTokens: acc.completionTokens + row.completionTokens,
      costEstimate: acc.costEstimate + row.costEstimate,
      toolCalls: acc.toolCalls + row.toolCalls,
      errors: acc.errors + row.errors,
    }),
    {
      requests: 0,
      promptTokens: 0,
      completionTokens: 0,
      costEstimate: 0,
      toolCalls: 0,
      errors: 0,
    },
  );

  const tableColumns: DataTableColumn<UsageDailyRow>[] = [
    { id: "day", header: "Day", cell: (row) => row.day },
    { id: "requests", header: "Requests", cell: (row) => row.requests },
    {
      id: "tokens",
      header: "Tokens",
      cell: (row) => row.promptTokens + row.completionTokens,
    },
    {
      id: "cost",
      header: "Cost",
      cell: (row) => formatMoney(row.costEstimate, config),
    },
    { id: "tools", header: "Tool calls", cell: (row) => row.toolCalls },
    { id: "errors", header: "Errors", cell: (row) => row.errors },
  ];

  return (
    <div className="space-y-6">
      <FilterBar>
        <DateFilter
          label="From"
          value={filters.from ?? ""}
          onChange={(from) => updateFilters({ ...filters, from: from || undefined })}
        />
        <DateFilter
          label="To"
          value={filters.to ?? ""}
          onChange={(to) => updateFilters({ ...filters, to: to || undefined })}
        />
      </FilterBar>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <SummaryCard label="Requests" value={String(totals.requests)} />
        <SummaryCard label="Tokens" value={String(totals.promptTokens + totals.completionTokens)} />
        <SummaryCard label="Cost" value={formatMoney(totals.costEstimate, config)} />
        <SummaryCard label="Tool calls" value={String(totals.toolCalls)} />
        <SummaryCard label="Errors" value={String(totals.errors)} />
      </div>

      <Section title="Cost and requests by day">
        <div className="h-72 rounded-xl border border-border p-3">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="cost" tick={{ fontSize: 11 }} width={70} />
              <YAxis yAxisId="requests" orientation="right" tick={{ fontSize: 11 }} width={40} />
              <Tooltip />
              <Legend />
              <Bar
                yAxisId="cost"
                dataKey="costEstimate"
                name="Cost"
                fill="currentColor"
                className="fill-foreground/70"
              />
              <Line
                yAxisId="requests"
                type="monotone"
                dataKey="requests"
                name="Requests"
                stroke="currentColor"
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Section>

      <DataTable
        columns={tableColumns}
        rows={rows}
        getRowId={(row) => row.day}
        emptyTitle="No usage in range"
      />
    </div>
  );
}

function FilterBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2 lg:grid-cols-4">
      {children}
    </div>
  );
}

function SelectFilter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  const id = label.toLowerCase().replace(/\s+/g, "-");
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className={cn(
          "flex h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none",
          "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        )}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">All</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function DateFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = label.toLowerCase();
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent className="text-xl font-semibold">{value}</CardContent>
    </Card>
  );
}
