"use client";

import type { Kpis } from "@opsinsight/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  DataTable,
  ErrorState,
  LoadingState,
  Money,
  PageHeader,
  Quantity,
  Section,
  StatusBadge,
  type DataTableColumn,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MarkdownLite } from "@/features/chat/components/markdown-lite";
import { isApiError } from "@/lib/api";
import { formatMoney, getFormatConfig } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

import { downloadReport, fetchReport, reportNeedsPolling, retryReport } from "./api";

type ReportDetailPageProps = {
  reportId: string;
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ReportDetailPage({ reportId }: ReportDetailPageProps) {
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: queryKeys.reports.detail(reportId),
    queryFn: () => fetchReport(reportId),
    refetchInterval: (query) => (reportNeedsPolling(query.state.data) ? 3000 : false),
  });

  const retryMutation = useMutation({
    mutationFn: () => retryReport(reportId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      toast.success("Retry queued");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Retry failed");
    },
  });

  if (detailQuery.isLoading) {
    return <LoadingState label="Loading report…" />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        message={isApiError(detailQuery.error) ? detailQuery.error.message : "Report not found"}
        correlationId={isApiError(detailQuery.error) ? detailQuery.error.correlationId : undefined}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  const report = detailQuery.data;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title={`Week of ${report.weekStart}`}
        description={report.datasetName ?? report.datasetId}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/reports" className={cn(buttonVariants({ variant: "outline" }))}>
              Back
            </Link>
            {report.status === "DONE" ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void downloadReport(reportId).catch((error) => {
                    toast.error(isApiError(error) ? error.message : "Download failed");
                  });
                }}
              >
                Download
              </Button>
            ) : null}
            {report.status === "FAILED" ? (
              <Button
                type="button"
                disabled={retryMutation.isPending}
                onClick={() => retryMutation.mutate()}
              >
                Retry
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <StatusBadge kind="report" status={report.status} />
        <span>Created {formatDateTime(report.createdAt)}</span>
        <span>Finished {formatDateTime(report.finishedAt)}</span>
      </div>

      {report.error ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {report.error}
        </p>
      ) : null}

      {report.kpis ? <KpiSections kpis={report.kpis} /> : null}

      <Section title="Narrative">
        {report.contentMd ? (
          <div className="rounded-xl border border-border p-4">
            <MarkdownLite text={report.contentMd} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {report.status === "QUEUED" || report.status === "RUNNING"
              ? "Narrative will appear when the report finishes."
              : "No narrative available."}
          </p>
        )}
      </Section>
    </div>
  );
}

function KpiSections({ kpis }: { kpis: Kpis }) {
  const config = getFormatConfig();
  const pct =
    kpis.headline.wowNetSalesPct == null
      ? "—"
      : `${kpis.headline.wowNetSalesPct > 0 ? "+" : ""}${(kpis.headline.wowNetSalesPct * 100).toFixed(1)}%`;

  const topColumns: DataTableColumn<Kpis["topSellers"][number]>[] = [
    { id: "product", header: "Product", cell: (r) => r.productName },
    {
      id: "revenue",
      header: "Net revenue",
      cell: (r) => (r.netRevenue == null ? "—" : <Money value={r.netRevenue} />),
    },
    {
      id: "qty",
      header: "Qty",
      cell: (r) => (r.quantity == null ? "—" : <Quantity value={r.quantity} />),
    },
  ];

  const decliningColumns: DataTableColumn<Kpis["decliningProducts"][number]>[] = [
    { id: "product", header: "Product", cell: (r) => r.productName },
    {
      id: "change",
      header: "Change",
      cell: (r) => (r.pctChange == null ? "—" : `${(r.pctChange * 100).toFixed(1)}%`),
    },
    {
      id: "current",
      header: "Current",
      cell: (r) => (r.currentRevenue == null ? "—" : <Money value={r.currentRevenue} />),
    },
  ];

  const categoryColumns: DataTableColumn<Kpis["categories"][number]>[] = [
    { id: "category", header: "Category", cell: (r) => r.category },
    { id: "revenue", header: "Net revenue", cell: (r) => <Money value={r.netRevenue} /> },
    { id: "qty", header: "Qty", cell: (r) => <Quantity value={r.quantity} /> },
  ];

  const lowStockColumns: DataTableColumn<Kpis["lowStock"][number]>[] = [
    { id: "product", header: "Product", cell: (r) => r.productName },
    { id: "store", header: "Store", cell: (r) => r.storeName },
    { id: "onHand", header: "On hand", cell: (r) => <Quantity value={r.onHandQty} /> },
    { id: "reorder", header: "Reorder", cell: (r) => <Quantity value={r.reorderLevel} /> },
  ];

  return (
    <div className="space-y-8">
      <Section title="Headline">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Net sales</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">
              <Money value={kpis.headline.netSales} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">WoW change</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">{pct}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Quantity</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">
              <Quantity value={kpis.headline.quantity} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Avg ticket</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">
              {kpis.headline.averageTicket == null ? (
                "—"
              ) : (
                <Money value={kpis.headline.averageTicket} />
              )}
            </CardContent>
          </Card>
        </div>
      </Section>

      <Section title="Daily sales">
        <div className="h-72 rounded-xl border border-border p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={kpis.daily}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={(value: number) => formatMoney(value, config)}
                width={80}
              />
              <Tooltip
                formatter={(value) =>
                  typeof value === "number" ? formatMoney(value, config) : String(value)
                }
              />
              <Legend />
              <Bar
                dataKey="netRevenue"
                name="Net revenue"
                fill="currentColor"
                className="fill-foreground/80"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Section>

      <Section title="Top sellers">
        <DataTable
          columns={topColumns}
          rows={kpis.topSellers}
          getRowId={(row) => row.productName}
          emptyTitle="No top sellers"
        />
      </Section>
      <Section title="Declining products">
        <DataTable
          columns={decliningColumns}
          rows={kpis.decliningProducts}
          getRowId={(row) => row.productName}
          emptyTitle="No declining products"
        />
      </Section>
      <Section title="Categories">
        <DataTable
          columns={categoryColumns}
          rows={kpis.categories}
          getRowId={(row) => row.category}
          emptyTitle="No categories"
        />
      </Section>
      <Section title="Low stock">
        <DataTable
          columns={lowStockColumns}
          rows={kpis.lowStock}
          getRowId={(row) => `${row.productName}|${row.storeName}`}
          emptyTitle="No low-stock items"
        />
      </Section>
    </div>
  );
}
