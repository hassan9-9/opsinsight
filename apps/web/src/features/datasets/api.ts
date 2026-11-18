import type { ActiveDatasetResponse, DatasetSummary } from "@opsinsight/shared";

import { apiFetch } from "@/lib/api";

export async function fetchActiveDataset(): Promise<ActiveDatasetResponse> {
  return apiFetch<ActiveDatasetResponse>("/datasets/active");
}

export async function fetchDatasets(): Promise<DatasetSummary[]> {
  return apiFetch<DatasetSummary[]>("/datasets");
}

export async function activateDataset(id: string): Promise<DatasetSummary> {
  return apiFetch<DatasetSummary>(`/datasets/${id}/activate`, { method: "POST" });
}
