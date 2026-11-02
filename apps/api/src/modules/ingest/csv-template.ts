import type { ImportFileType } from "@opsinsight/shared";
import { z } from "zod";

const decimal = z
  .string()
  .regex(
    /^(?:0|[1-9]\d{0,13})(?:\.\d{1,4})?$/,
    "must be a non-negative decimal with up to 4 places",
  );

const positiveDecimal = decimal.refine((value) => Number(value) > 0, "must be greater than 0");

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .refine(isRealUtcDate, "must be a real calendar date");

const label = z.string().trim().min(1).max(200);
const externalId = z.string().trim().min(1).max(64);

export const productRowSchema = z.object({
  externalId,
  name: label,
  category: z.string().trim().min(1).max(100),
  unitPrice: decimal,
  unitCost: decimal,
});

export const storeRowSchema = z.object({
  externalId,
  name: label,
});

export const salesRowSchema = z.object({
  businessDate: isoDate,
  storeExternalId: externalId,
  productExternalId: externalId,
  quantity: positiveDecimal,
  netAmount: decimal,
  grossAmount: decimal,
  checkRef: z.string().trim().min(1).max(64),
});

export const inventoryRowSchema = z.object({
  snapshotDate: isoDate,
  storeExternalId: externalId,
  productExternalId: externalId,
  onHandQty: decimal,
  reorderLevel: decimal,
});

export type ProductRow = z.infer<typeof productRowSchema>;
export type StoreRow = z.infer<typeof storeRowSchema>;
export type SalesRow = z.infer<typeof salesRowSchema>;
export type InventoryRow = z.infer<typeof inventoryRowSchema>;
export type ParsedRow = ProductRow | StoreRow | SalesRow | InventoryRow;

const HEADERS: Record<ImportFileType, readonly string[]> = {
  PRODUCTS: ["externalId", "name", "category", "unitPrice", "unitCost"],
  STORES: ["externalId", "name"],
  SALES: [
    "businessDate",
    "storeExternalId",
    "productExternalId",
    "quantity",
    "netAmount",
    "grossAmount",
    "checkRef",
  ],
  INVENTORY: ["snapshotDate", "storeExternalId", "productExternalId", "onHandQty", "reorderLevel"],
};

const EXAMPLES: Record<ImportFileType, readonly (readonly string[])[]> = {
  PRODUCTS: [
    ["sku-001", "House Burger", "Mains", "12.5000", "4.2500"],
    ["sku-002", "Lemonade", "Drinks", "3.0000", "0.4000"],
  ],
  STORES: [
    ["store-downtown", "Downtown Flagship"],
    ["store-harbor", "Harbor Mall"],
  ],
  SALES: [
    ["2025-06-02", "store-downtown", "sku-001", "2", "25.0000", "27.5000", "chk-1001"],
    ["2025-06-02", "store-harbor", "sku-002", "1", "3.0000", "3.3000", "chk-1002"],
  ],
  INVENTORY: [
    ["2025-06-02", "store-downtown", "sku-001", "40", "12"],
    ["2025-06-02", "store-harbor", "sku-002", "8", "10"],
  ],
};

const SCHEMAS = {
  PRODUCTS: productRowSchema,
  STORES: storeRowSchema,
  SALES: salesRowSchema,
  INVENTORY: inventoryRowSchema,
} as const;

export function headersFor(fileType: ImportFileType): readonly string[] {
  return HEADERS[fileType];
}

export function templateCsv(fileType: ImportFileType): string {
  const header = HEADERS[fileType];
  const lines = [header.join(","), ...EXAMPLES[fileType].map((row) => row.join(","))];
  return `${lines.join("\n")}\n`;
}

/** Null when the header matches the template exactly, including column order. */
export function headerMismatch(
  expected: readonly string[],
  actual: readonly string[],
): string | null {
  if (
    actual.length === expected.length &&
    actual.every((column, index) => column === expected[index])
  ) {
    return null;
  }
  return `Expected header "${expected.join(",")}". Received "${actual.join(",")}".`;
}

export function zipRow(
  header: readonly string[],
  cells: readonly string[],
): Record<string, string> | { error: string } {
  if (cells.length !== header.length) {
    return { error: `expected ${header.length} columns, received ${cells.length}` };
  }
  const record: Record<string, string> = {};
  for (let index = 0; index < header.length; index += 1) {
    const key = header[index];
    if (key === undefined) return { error: "missing header column" };
    record[key] = cells[index] ?? "";
  }
  return record;
}

export function parseDataRow(
  fileType: ImportFileType,
  record: Record<string, string>,
): { ok: true; data: ParsedRow } | { ok: false; reason: string } {
  const parsed = SCHEMAS[fileType].safeParse(record);
  if (parsed.success) return { ok: true, data: parsed.data };
  return { ok: false, reason: formatIssues(parsed.error.issues) };
}

export function isRealUtcDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function utcDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error("utcDate requires YYYY-MM-DD");
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

export function formatDbDate(value: Date): string {
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatIssues(issues: { path: PropertyKey[]; message: string }[]): string {
  return issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "row";
      return `${path}: ${issue.message}`;
    })
    .join("; ");
}
