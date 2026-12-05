"use client";

import type { DatasetDetail, ImportRunResponse } from "@opsinsight/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import {
  DataTable,
  DateRangeText,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Section,
  StatusBadge,
  type DataTableColumn,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-provider";
import { isApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

import { activateDataset, deleteDataset, fetchDataset, updateDataset } from "./api";
import { cannotActivateReason } from "./cannot-activate-reason";
import { UploadPanel } from "./upload-panel";

type DatasetDetailPageProps = {
  datasetId: string;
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

export function DatasetDetailPage({ datasetId }: DatasetDetailPageProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const router = useRouter();
  const queryClient = useQueryClient();
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [expandedImport, setExpandedImport] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: queryKeys.datasets.detail(datasetId),
    queryFn: () => fetchDataset(datasetId),
  });

  const invalidateDatasetQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.datasets.detail(datasetId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.datasets.list() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.datasets.active() }),
    ]);
  };

  const activateMutation = useMutation({
    mutationFn: () => activateDataset(datasetId),
    onSuccess: async () => {
      await invalidateDatasetQueries();
      toast.success("Dataset activated");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Could not activate");
    },
  });

  const renameMutation = useMutation({
    mutationFn: (name: string) => updateDataset(datasetId, { name }),
    onSuccess: async () => {
      setRenaming(false);
      await invalidateDatasetQueries();
      toast.success("Dataset renamed");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Rename failed");
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => updateDataset(datasetId, { archive: true }),
    onSuccess: async () => {
      await invalidateDatasetQueries();
      toast.success("Dataset archived");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Archive failed");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteDataset(datasetId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.datasets.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.datasets.active() }),
      ]);
      toast.success("Dataset deleted");
      router.push("/data");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Delete failed");
    },
  });

  if (detailQuery.isLoading) {
    return <LoadingState label="Loading dataset…" />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        message={isApiError(detailQuery.error) ? detailQuery.error.message : "Dataset not found"}
        correlationId={isApiError(detailQuery.error) ? detailQuery.error.correlationId : undefined}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  const dataset = detailQuery.data;
  const activateBlocked = cannotActivateReason(dataset.status);

  const importColumns: DataTableColumn<ImportRunResponse>[] = [
    { id: "fileType", header: "File type", cell: (row) => row.fileType },
    {
      id: "status",
      header: "Status",
      cell: (row) => <Badge variant="secondary">{row.status}</Badge>,
    },
    { id: "accepted", header: "Accepted", cell: (row) => row.accepted },
    { id: "rejected", header: "Rejected", cell: (row) => row.rejected },
    {
      id: "started",
      header: "Started",
      cell: (row) => formatDateTime(row.startedAt),
    },
    {
      id: "finished",
      header: "Finished",
      cell: (row) => formatDateTime(row.finishedAt),
    },
    {
      id: "details",
      header: "Details",
      cell: (row) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={(event) => {
            event.stopPropagation();
            setExpandedImport((id) => (id === row.id ? null : row.id));
          }}
        >
          {expandedImport === row.id ? "Hide" : "Show"}
        </Button>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title={dataset.name}
        description={`Source ${dataset.source}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => router.push("/data")}>
              Back
            </Button>
            {activateBlocked ? (
              <span className="self-center text-xs text-muted-foreground">{activateBlocked}</span>
            ) : (
              <Button
                type="button"
                disabled={activateMutation.isPending}
                onClick={() => activateMutation.mutate()}
              >
                Set active
              </Button>
            )}
            {isAdmin ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setNameDraft(dataset.name);
                    setRenaming(true);
                  }}
                >
                  Rename
                </Button>
                {dataset.status !== "ARCHIVED" ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={archiveMutation.isPending}
                    onClick={() => {
                      if (window.confirm(`Archive “${dataset.name}”?`)) {
                        archiveMutation.mutate();
                      }
                    }}
                  >
                    Archive
                  </Button>
                ) : null}
                {dataset.source !== "SEED" ? (
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={deleteMutation.isPending}
                    onClick={() => {
                      if (
                        window.confirm(`Permanently delete “${dataset.name}” and all of its facts?`)
                      ) {
                        deleteMutation.mutate();
                      }
                    }}
                  >
                    Delete
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge kind="dataset" status={dataset.status} />
        {dataset.dateFrom && dataset.dateTo ? (
          <DateRangeText period={{ from: dataset.dateFrom, to: dataset.dateTo }} />
        ) : (
          <span className="text-sm text-muted-foreground">No date range yet</span>
        )}
      </div>

      {renaming ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const next = nameDraft.trim();
            if (!next) return;
            renameMutation.mutate(next);
          }}
        >
          <Input
            value={nameDraft}
            onChange={(event) => setNameDraft(event.target.value)}
            aria-label="Dataset name"
            className="max-w-sm"
          />
          <Button type="submit" disabled={renameMutation.isPending}>
            Save
          </Button>
          <Button type="button" variant="ghost" onClick={() => setRenaming(false)}>
            Cancel
          </Button>
        </form>
      ) : null}

      <RowCountCards dataset={dataset} />

      {isAdmin ? <UploadPanel datasetId={datasetId} /> : null}

      <Section title="Import history">
        <DataTable
          columns={importColumns}
          rows={dataset.imports}
          getRowId={(row) => row.id}
          emptyTitle="No imports yet"
          emptyDescription="Upload CSV files to populate this dataset."
        />
        {expandedImport
          ? (() => {
              const run = dataset.imports.find((item) => item.id === expandedImport);
              if (!run) return null;
              return (
                <div className="mt-3 space-y-2 rounded-xl border border-border p-4 text-sm">
                  {run.error ? <p className="text-destructive">{run.error}</p> : null}
                  {run.rejectedSamples.length === 0 ? (
                    <p className="text-muted-foreground">No rejected sample rows.</p>
                  ) : (
                    <ul className="list-disc space-y-1 pl-5">
                      {run.rejectedSamples.map((sample) => (
                        <li key={`${sample.row}-${sample.reason}`}>
                          Row {sample.row}: {sample.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })()
          : null}
      </Section>

      <SampleTables dataset={dataset} />
    </div>
  );
}

function RowCountCards({ dataset }: { dataset: DatasetDetail }) {
  const counts = dataset.rowCounts;
  if (!counts) {
    return (
      <EmptyState title="No row counts" description="Counts appear after a successful import." />
    );
  }
  const items = [
    { label: "Stores", value: counts.stores },
    { label: "Categories", value: counts.categories },
    { label: "Products", value: counts.products },
    { label: "Sales lines", value: counts.salesLines },
    { label: "Inventory", value: counts.inventorySnapshots },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {items.map((item) => (
        <Card key={item.label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {item.label}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {item.value.toLocaleString()}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

type ProductSample = DatasetDetail["sample"]["products"][number];
type StoreSample = DatasetDetail["sample"]["stores"][number];
type SalesLineSample = DatasetDetail["sample"]["salesLines"][number];

function SampleTables({ dataset }: { dataset: DatasetDetail }) {
  const productColumns: DataTableColumn<ProductSample>[] = [
    { id: "externalId", header: "External id", cell: (r) => r.externalId },
    { id: "name", header: "Name", cell: (r) => r.name },
    { id: "category", header: "Category", cell: (r) => r.category },
    { id: "unitPrice", header: "Unit price", cell: (r) => r.unitPrice },
    { id: "unitCost", header: "Unit cost", cell: (r) => r.unitCost },
  ];
  const storeColumns: DataTableColumn<StoreSample>[] = [
    { id: "externalId", header: "External id", cell: (r) => r.externalId },
    { id: "name", header: "Name", cell: (r) => r.name },
  ];
  const salesColumns: DataTableColumn<SalesLineSample>[] = [
    { id: "businessDate", header: "Date", cell: (r) => r.businessDate },
    { id: "store", header: "Store", cell: (r) => r.storeExternalId },
    { id: "product", header: "Product", cell: (r) => r.productExternalId },
    { id: "quantity", header: "Qty", cell: (r) => r.quantity },
    { id: "net", header: "Net", cell: (r) => r.netAmount },
  ];

  return (
    <div className="space-y-6">
      <Section title="Sample products">
        <DataTable
          columns={productColumns}
          rows={dataset.sample.products}
          getRowId={(r) => r.externalId}
          emptyTitle="No product samples"
        />
      </Section>
      <Section title="Sample stores">
        <DataTable
          columns={storeColumns}
          rows={dataset.sample.stores}
          getRowId={(r) => r.externalId}
          emptyTitle="No store samples"
        />
      </Section>
      <Section title="Sample sales lines">
        <DataTable
          columns={salesColumns}
          rows={dataset.sample.salesLines}
          getRowId={(r) =>
            `${r.businessDate}|${r.storeExternalId}|${r.productExternalId}|${r.checkRef}|${r.quantity}|${r.netAmount}`
          }
          emptyTitle="No sales samples"
        />
      </Section>
    </div>
  );
}
