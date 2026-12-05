/** @vitest-environment jsdom */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ImportSummary } from "@opsinsight/shared";

import { queryKeys } from "@/lib/query-keys";

import { ImportSummaryInline, UploadPanel } from "./upload-panel";

const summary: ImportSummary = {
  importRun: {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    fileType: "PRODUCTS",
    status: "SUCCEEDED",
    accepted: 8,
    rejected: 2,
    rejectedSamples: [
      { row: 3, reason: "bad price" },
      { row: 5, reason: "missing name" },
    ],
    error: null,
    startedAt: "2024-01-01T00:00:00.000Z",
    finishedAt: "2024-01-01T00:00:01.000Z",
  },
  dataset: {
    id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
    name: "CSV Demo",
    source: "CSV",
    status: "READY",
    rowCounts: {
      stores: 0,
      categories: 1,
      products: 8,
      salesLines: 0,
      inventorySnapshots: 0,
    },
    dateFrom: null,
    dateTo: null,
    createdAt: "2024-01-01T00:00:00.000Z",
  },
};

vi.mock("./api", () => ({
  downloadTemplate: vi.fn(),
  uploadImport: vi.fn(async () => summary),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderUpload(datasetId = summary.dataset.id) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(client, "invalidateQueries");

  render(
    <QueryClientProvider client={client}>
      <UploadPanel datasetId={datasetId} />
    </QueryClientProvider>,
  );

  return { client, invalidateSpy };
}

describe("UploadPanel", () => {
  it("shows ImportSummary after upload and invalidates dataset queries", async () => {
    const { uploadImport } = await import("./api");
    const { invalidateSpy } = renderUpload();

    const input = screen
      .getByTestId("upload-PRODUCTS")
      .querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["sku,name\n"], "products.csv", { type: "text/csv" });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByTestId("import-summary")).toBeTruthy();
    });

    expect(screen.getByText(/Accepted 8/)).toBeTruthy();
    expect(screen.getByText(/Row 3: bad price/)).toBeTruthy();
    expect(uploadImport).toHaveBeenCalledWith(summary.dataset.id, "PRODUCTS", file);

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: queryKeys.datasets.detail(summary.dataset.id),
      });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.datasets.list() });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.datasets.active() });
    });
  });

  it("renders ImportSummaryInline independently", () => {
    render(<ImportSummaryInline summary={summary} />);
    expect(screen.getByTestId("import-summary").textContent).toContain("READY");
  });
});
