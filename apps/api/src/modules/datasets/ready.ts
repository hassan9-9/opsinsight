/**
 * A dataset is READY once it has products, stores, and at least one sales line.
 * Inventory is optional. Anything short of that stays IMPORTING.
 */
export function statusAfterImport(counts: {
  products: number;
  stores: number;
  salesLines: number;
}): "READY" | "IMPORTING" {
  if (counts.products > 0 && counts.stores > 0 && counts.salesLines > 0) return "READY";
  return "IMPORTING";
}
