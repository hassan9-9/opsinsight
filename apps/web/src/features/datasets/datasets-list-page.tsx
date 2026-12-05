"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import {
  DataTable,
  DateRangeText,
  PageHeader,
  StatusBadge,
  type DataTableColumn,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-provider";
import { isApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { DatasetSummary } from "@opsinsight/shared";

import { activateDataset, createDataset, fetchDatasets } from "./api";
import { cannotActivateReason } from "./cannot-activate-reason";
import { CreateDatasetDialog } from "./create-dataset-dialog";

function formatCreatedAt(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function DatasetsListPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const router = useRouter();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);

  const listQuery = useQuery({
    queryKey: queryKeys.datasets.list(),
    queryFn: fetchDatasets,
  });

  const activateMutation = useMutation({
    mutationFn: activateDataset,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.datasets.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.datasets.active() }),
      ]);
      toast.success("Dataset activated");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Could not activate dataset");
    },
  });

  const createMutation = useMutation({
    mutationFn: createDataset,
    onSuccess: async (dataset) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.datasets.list() });
      toast.success("Dataset created");
      router.push(`/data/${dataset.id}`);
    },
  });

  const columns: DataTableColumn<DatasetSummary>[] = [
    {
      id: "name",
      header: "Name",
      cell: (row) => <span className="font-medium">{row.name}</span>,
    },
    {
      id: "source",
      header: "Source",
      cell: (row) => row.source,
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => <StatusBadge kind="dataset" status={row.status} />,
    },
    {
      id: "range",
      header: "Date range",
      cell: (row) =>
        row.dateFrom && row.dateTo ? (
          <DateRangeText period={{ from: row.dateFrom, to: row.dateTo }} />
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: "counts",
      header: "Products / sales",
      cell: (row) =>
        row.rowCounts ? (
          <span>
            {row.rowCounts.products.toLocaleString()} / {row.rowCounts.salesLines.toLocaleString()}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: "created",
      header: "Created",
      cell: (row) => formatCreatedAt(row.createdAt),
    },
    {
      id: "actions",
      header: "Actions",
      cell: (row) => {
        const reason = cannotActivateReason(row.status);
        if (reason) {
          return <span className="text-xs text-muted-foreground">{reason}</span>;
        }
        return (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={activateMutation.isPending}
            onClick={(event) => {
              event.stopPropagation();
              activateMutation.mutate(row.id);
            }}
          >
            Activate
          </Button>
        );
      },
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Data"
        description="Browse datasets, activate one for Ask and Reports, and manage CSV imports."
        actions={
          isAdmin ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              New dataset
            </Button>
          ) : null
        }
      />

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
                  : "Could not load datasets",
                correlationId: isApiError(listQuery.error)
                  ? listQuery.error.correlationId
                  : undefined,
              }
            : null
        }
        emptyTitle="No datasets"
        emptyDescription="Create a CSV dataset or seed the demo data from the API."
        onRetry={() => void listQuery.refetch()}
        onRowClick={(row) => router.push(`/data/${row.id}`)}
      />

      {isAdmin ? (
        <CreateDatasetDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          onSubmit={async (values) => {
            await createMutation.mutateAsync(values);
          }}
        />
      ) : null}
    </div>
  );
}
