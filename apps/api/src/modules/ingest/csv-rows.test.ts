import { describe, expect, it } from "vitest";

import { batch } from "./batch";
import { headerMismatch, headersFor, parseDataRow, templateCsv, zipRow } from "./csv-template";
import { recordRejection, REJECTION_SAMPLE_CAP } from "./rejections";
import { claimExternalId, resolveExternalId } from "./references";

function record(fileType: Parameters<typeof headersFor>[0], cells: string[]) {
  const zipped = zipRow(headersFor(fileType), cells);
  if ("error" in zipped) return zipped;
  return parseDataRow(fileType, zipped);
}

describe("CSV row validators", () => {
  it("accepts a good row for each file type", () => {
    expect(
      record("PRODUCTS", ["sku-001", "House Burger", "Mains", "12.5000", "4.2500"]),
    ).toMatchObject({
      ok: true,
    });
    expect(record("STORES", ["store-downtown", "Downtown Flagship"])).toMatchObject({ ok: true });
    expect(
      record("SALES", [
        "2025-06-02",
        "store-downtown",
        "sku-001",
        "2",
        "25.0000",
        "27.5000",
        "chk-1001",
      ]),
    ).toMatchObject({ ok: true });
    expect(
      record("INVENTORY", ["2025-06-02", "store-downtown", "sku-001", "40", "12"]),
    ).toMatchObject({
      ok: true,
    });
  });

  it("rejects a bad row for each file type", () => {
    expect(record("PRODUCTS", ["sku-001", "House Burger", "Mains", "-1", "4"])).toMatchObject({
      ok: false,
    });
    expect(record("STORES", ["", "Downtown"])).toMatchObject({ ok: false });
    expect(
      record("SALES", ["2025-02-31", "store-downtown", "sku-001", "2", "25", "27", "chk-1"]),
    ).toMatchObject({ ok: false });
    expect(
      record("INVENTORY", ["2025-06-02", "store-downtown", "sku-001", "-5", "12"]),
    ).toMatchObject({
      ok: false,
    });
  });

  it("rejects a data row whose column count does not match the header", () => {
    expect(zipRow(headersFor("STORES"), ["only-one"])).toEqual({
      error: "expected 2 columns, received 1",
    });
  });

  it("describes a header that does not match the template", () => {
    expect(headerMismatch(headersFor("STORES"), ["externalId", "name"])).toBeNull();
    expect(headerMismatch(headersFor("STORES"), ["name", "externalId"])).toContain(
      "Expected header",
    );
  });

  it("renders a template whose example rows pass validation", () => {
    for (const fileType of ["PRODUCTS", "STORES", "SALES", "INVENTORY"] as const) {
      const lines = templateCsv(fileType).trim().split("\n");
      expect(lines[0]).toBe(headersFor(fileType).join(","));
      expect(lines).toHaveLength(3);
      const header = lines[0]?.split(",") ?? [];
      for (const line of lines.slice(1)) {
        const cells = line?.split(",") ?? [];
        const zipped = zipRow(header, cells);
        expect(zipped).not.toHaveProperty("error");
        if (!("error" in zipped)) {
          expect(parseDataRow(fileType, zipped).ok).toBe(true);
        }
      }
    }
  });
});

describe("referential resolution", () => {
  const stores = new Map([["store-downtown", "store-id"]]);
  const products = new Map([["sku-001", "product-id"]]);

  it("resolves a known external id and rejects an unknown one", () => {
    expect(resolveExternalId(stores, "store-downtown")).toBe("store-id");
    expect(resolveExternalId(products, "missing")).toBeNull();
  });

  it("claims an external id once and rejects duplicates in the file or the dataset", () => {
    const seen = new Set<string>();
    expect(claimExternalId(seen, products, "sku-002")).toBeNull();
    expect(claimExternalId(seen, products, "sku-002")).toMatch(/duplicate externalId/);
    expect(claimExternalId(seen, products, "sku-001")).toMatch(/duplicate externalId/);
  });
});

describe("rejection sampling cap", () => {
  it("stores the first 100 reasons and keeps counting after that", () => {
    const state = { rejected: 0, samples: [] as { row: number; reason: string }[] };
    for (let row = 1; row <= REJECTION_SAMPLE_CAP + 5; row += 1) {
      recordRejection(state, { row, reason: `bad ${row}` });
    }
    expect(state.rejected).toBe(REJECTION_SAMPLE_CAP + 5);
    expect(state.samples).toHaveLength(REJECTION_SAMPLE_CAP);
    expect(state.samples[0]).toEqual({ row: 1, reason: "bad 1" });
    expect(state.samples.at(-1)).toEqual({
      row: REJECTION_SAMPLE_CAP,
      reason: `bad ${REJECTION_SAMPLE_CAP}`,
    });
  });
});

describe("import batching", () => {
  it("splits a remainder and rejects a non-positive size", () => {
    expect(batch([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(batch([], 100)).toEqual([]);
    expect(() => batch([1], 0)).toThrow(/positive integer/);
  });
});
