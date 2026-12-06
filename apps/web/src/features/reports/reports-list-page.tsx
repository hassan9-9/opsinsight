"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { DataTable, PageHeader, StatusBadge, type DataTableColumn } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button";
import { isApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import type { ReportSummary } from "@opsinsight/shared";

import {
  createReport,
  fetchReports,
  fetchSuggestedWeek,
  reportsNeedPolling,
  retryReport,
} from "./api";
import { GenerateReportDialog } from "./generate-report-dialog";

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

export function ReportsListPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [generateOpen, setGenerateOpen] = useState(false);

  const listQuery = useQuery({
    queryKey: queryKeys.reports.list(),
    queryFn: fetchReports,
    refetchInterval: (query) => (reportsNeedPolling(query.state.data) ? 3000 : false),
  });

  const suggestedQuery = useQuery({
    queryKey: [...queryKeys.reports.all, "suggested-week"] as const,
    queryFn: fetchSuggestedWeek,
    enabled: generateOpen,
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: createReport,
    onSuccess: async (report) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      toast.success(`Report queued for week of ${report.weekStart}`);
    },
  });

  const retryMutation = useMutation({
    mutationFn: retryReport,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      toast.success("Retry queued");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Retry failed");
    },
  });

  const columns: DataTableColumn<ReportSummary>[] = [
    {
      id: "dataset",
      header: "Dataset",
      cell: (row) => row.datasetName ?? row.datasetId,
    },
    {
      id: "week",
      header: "Week of",
      cell: (row) => row.weekStart,
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => <StatusBadge kind="report" status={row.status} />,
    },
    {
      id: "created",
      header: "Created",
      cell: (row) => formatDateTime(row.createdAt),
    },
    {
      id: "finished",
      header: "Finished",
      cell: (row) => formatDateTime(row.finishedAt),
    },
    {
      id: "actions",
      header: "Actions",
      cell: (row) => (
        <div
          className="flex flex-wrap items-center gap-2"
          onClick={(event) => event.stopPropagation()}
        >
          <Link
            href={`/reports/${row.id}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            Open
          </Link>
          {row.status === "FAILED" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={retryMutation.isPending}
              onClick={() => retryMutation.mutate(row.id)}
            >
              Retry
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Reports"
        description="Weekly management reports for READY datasets."
        actions={
          <Button type="button" onClick={() => setGenerateOpen(true)}>
            Generate report
          </Button>
        }
      />

      {listQuery.data?.some((row) => row.status === "FAILED" && row.error) ? (
        <p className="text-sm text-muted-foreground">
          Failed reports show an error on the detail page; use Retry on the row to re-queue.
        </p>
      ) : null}

      <DataTable
        columns={columns}
        rows={listQuery.data ?? []}
        getRowId={(row) => row.id}
        loading={listQuery.isLoading}
        error={
          listQuery.isError
            ? {
                message: isApiError(listQuery.error)
                  ? listQuery.error.message
                  : "Could not load reports",
                correlationId: isApiError(listQuery.error)
                  ? listQuery.error.correlationId
                  : undefined,
              }
            : null
        }
        emptyTitle="No reports yet"
        emptyDescription="Generate a weekly report for your active READY dataset."
        onRetry={() => void listQuery.refetch()}
        onRowClick={(row) => router.push(`/reports/${row.id}`)}
      />

      <GenerateReportDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        suggestedWeekStart={suggestedQuery.data?.weekStart}
        reports={listQuery.data ?? []}
        onSubmit={async (values) => {
          await createMutation.mutateAsync(values);
        }}
      />
    </div>
  );
}
