import type {
  ActiveDatasetResponse,
  CreateDatasetRequest,
  DatasetDetail,
  DatasetSummary,
  ImportFileType,
  ImportSummary,
  UpdateDatasetRequest,
} from "@opsinsight/shared";

import { API_BASE, apiFetch } from "@/lib/api";

export async function fetchActiveDataset(): Promise<ActiveDatasetResponse> {
  return apiFetch<ActiveDatasetResponse>("/datasets/active");
}

export async function fetchDatasets(): Promise<DatasetSummary[]> {
  return apiFetch<DatasetSummary[]>("/datasets");
}

export async function fetchDataset(id: string): Promise<DatasetDetail> {
  return apiFetch<DatasetDetail>(`/datasets/${id}`);
}

export async function createDataset(body: CreateDatasetRequest): Promise<DatasetSummary> {
  return apiFetch<DatasetSummary>("/datasets", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function updateDataset(
  id: string,
  body: UpdateDatasetRequest,
): Promise<DatasetSummary> {
  return apiFetch<DatasetSummary>(`/datasets/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export async function deleteDataset(id: string): Promise<{ deleted: true }> {
  return apiFetch<{ deleted: true }>(`/datasets/${id}`, { method: "DELETE" });
}

export async function activateDataset(id: string): Promise<DatasetSummary> {
  return apiFetch<DatasetSummary>(`/datasets/${id}/activate`, { method: "POST" });
}

/**
 * Multipart CSV import. Do not set Content-Type — the browser must supply the boundary.
 */
export async function uploadImport(
  id: string,
  fileType: ImportFileType,
  file: File,
): Promise<ImportSummary> {
  const form = new FormData();
  form.append("file", file);
  return apiFetch<ImportSummary>(
    `/datasets/${id}/imports?fileType=${encodeURIComponent(fileType)}`,
    {
      method: "POST",
      body: form,
    },
  );
}

/**
 * Authenticated template download via Bearer header (never put the token in the URL).
 */
export async function downloadTemplate(fileType: ImportFileType): Promise<void> {
  const response = await apiFetch<Response>(`/datasets/templates/${fileType}`, {
    parseEnvelope: false,
    headers: { Accept: "text/csv" },
  });

  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition");
  const match = disposition?.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] ?? `${fileType.toLowerCase()}.csv`;

  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Exported for tests: the path used for template downloads (no token query params). */
export function templateDownloadPath(fileType: ImportFileType): string {
  return `${API_BASE}/datasets/templates/${fileType}`;
}
