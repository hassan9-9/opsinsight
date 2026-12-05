"use client";

import type { ImportFileType, ImportSummary } from "@opsinsight/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { Section } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { isApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

import { downloadTemplate, uploadImport } from "./api";

const FILE_TYPES: ImportFileType[] = ["PRODUCTS", "STORES", "SALES", "INVENTORY"];

type UploadPanelProps = {
  datasetId: string;
};

export function UploadPanel({ datasetId }: UploadPanelProps) {
  const queryClient = useQueryClient();
  const [summaries, setSummaries] = useState<Partial<Record<ImportFileType, ImportSummary>>>({});
  const [pendingType, setPendingType] = useState<ImportFileType | null>(null);

  const uploadMutation = useMutation({
    mutationFn: ({ fileType, file }: { fileType: ImportFileType; file: File }) =>
      uploadImport(datasetId, fileType, file),
    onSuccess: async (summary, variables) => {
      setSummaries((prev) => ({ ...prev, [variables.fileType]: summary }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.datasets.detail(datasetId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.datasets.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.datasets.active() }),
      ]);
      toast.success(`${variables.fileType} import finished`);
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Upload failed");
    },
    onSettled: () => setPendingType(null),
  });

  return (
    <Section
      title="Upload CSV"
      description="Upload PRODUCTS and STORES before SALES or INVENTORY. The API returns 409 if references are missing."
    >
      <div className="space-y-4">
        {FILE_TYPES.map((fileType) => {
          const summary = summaries[fileType];
          return (
            <div
              key={fileType}
              className="rounded-xl border border-border p-4"
              data-testid={`upload-${fileType}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{fileType}</p>
                  {(fileType === "SALES" || fileType === "INVENTORY") && (
                    <p className="text-xs text-muted-foreground">
                      Requires products and stores in this dataset first.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void downloadTemplate(fileType).catch((error) => {
                        toast.error(
                          isApiError(error) ? error.message : "Could not download template",
                        );
                      });
                    }}
                  >
                    Download template
                  </Button>
                  <label className="inline-flex cursor-pointer">
                    <span className="sr-only">Choose {fileType} file</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="block w-full max-w-[14rem] text-sm file:mr-2 file:rounded-md file:border-0 file:bg-secondary file:px-2 file:py-1 file:text-sm"
                      disabled={uploadMutation.isPending}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file) return;
                        setPendingType(fileType);
                        uploadMutation.mutate({ fileType, file });
                      }}
                    />
                  </label>
                </div>
              </div>
              {pendingType === fileType && uploadMutation.isPending ? (
                <p className="mt-3 text-sm text-muted-foreground">Uploading…</p>
              ) : null}
              {summary ? <ImportSummaryInline summary={summary} /> : null}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

export function ImportSummaryInline({ summary }: { summary: ImportSummary }) {
  const run = summary.importRun;
  return (
    <div className="mt-3 space-y-2 rounded-lg bg-muted/40 p-3 text-sm" data-testid="import-summary">
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant={
            run.status === "SUCCEEDED" ? "success" : run.status === "FAILED" ? "danger" : "warning"
          }
        >
          {run.status}
        </Badge>
        <span>
          Accepted {run.accepted} · Rejected {run.rejected}
        </span>
        <span className="text-muted-foreground">Dataset now {summary.dataset.status}</span>
      </div>
      {run.error ? <p className="text-destructive">{run.error}</p> : null}
      {run.rejectedSamples.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          {run.rejectedSamples.slice(0, 10).map((sample) => (
            <li key={`${sample.row}-${sample.reason}`}>
              Row {sample.row}: {sample.reason}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
