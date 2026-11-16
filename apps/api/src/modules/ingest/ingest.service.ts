import { Injectable } from "@nestjs/common";
import { HttpStatus } from "@nestjs/common";
import type { ImportFileType, ImportSummary, RowCounts } from "@opsinsight/shared";
import { Logger } from "nestjs-pino";

import { AppException } from "../../common/errors/app.exception";
import { AppConfigService } from "../../config/config.service";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { DescribeDatasetCache } from "../../redis/describe-dataset.cache";
import { statusAfterImport } from "../datasets/ready";
import { toDatasetSummary, toImportRun } from "../datasets/present";
import { batch } from "./batch";
import { HeaderMismatchError, iterateDataRows } from "./csv-stream";
import {
  headersFor,
  parseDataRow,
  utcDate,
  zipRow,
  type InventoryRow,
  type ProductRow,
  type SalesRow,
  type StoreRow,
} from "./csv-template";
import { recordRejection, type RejectionSample } from "./rejections";
import { claimExternalId, resolveExternalId } from "./references";

const IMPORT_TIMEOUT_MS = 180_000;

type Db = Prisma.TransactionClient;

@Injectable()
export class IngestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly logger: Logger,
    private readonly describeCache: DescribeDatasetCache,
  ) {}

  async importCsv(
    datasetId: string,
    fileType: ImportFileType,
    filePath: string,
  ): Promise<ImportSummary> {
    const dataset = await this.prisma.dataset.findFirst({
      where: { id: datasetId, deletedAt: null },
    });
    if (!dataset) throw AppException.notFound("Dataset", datasetId);
    if (dataset.status === "ARCHIVED") {
      throw AppException.conflict("Archived datasets cannot accept imports");
    }
    if (fileType === "SALES" || fileType === "INVENTORY") {
      await this.requireMasters(datasetId);
    }

    const run = await this.prisma.importRun.create({
      data: { datasetId, fileType, status: "RUNNING" },
    });

    try {
      return await this.prisma
        .$transaction(
          async (tx) => {
            const outcome = await this.consume(tx, datasetId, fileType, filePath);
            const updated = await this.refreshCounts(tx, datasetId);
            const finished = await tx.importRun.update({
              where: { id: run.id },
              data: {
                status: "SUCCEEDED",
                accepted: outcome.accepted,
                rejected: outcome.rejected,
                rejectedSamples: outcome.samples,
                finishedAt: new Date(),
              },
            });
            return { importRun: toImportRun(finished), dataset: toDatasetSummary(updated) };
          },
          { timeout: IMPORT_TIMEOUT_MS },
        )
        .then(async (summary) => {
          await this.describeCache.invalidate(datasetId);
          return summary;
        });
    } catch (error) {
      if (error instanceof HeaderMismatchError) {
        await this.finishFailed(run.id, error.message);
        throw AppException.validation(error.message, {
          expected: error.expected,
          received: error.received,
        });
      }
      const message = safeErrorMessage(error);
      const code = prismaCode(error);
      this.logger.error({ errName: errorName(error), prismaCode: code }, "CSV import failed");
      await this.finishFailed(run.id, message);
      await this.prisma.dataset.updateMany({
        where: { id: datasetId, status: { not: "ARCHIVED" } },
        data: { status: "FAILED" },
      });
      throw new AppException("IMPORT_FAILED", message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  private async requireMasters(datasetId: string): Promise<void> {
    const [products, stores] = await Promise.all([
      this.prisma.product.count({ where: { datasetId } }),
      this.prisma.store.count({ where: { datasetId } }),
    ]);
    if (products === 0 || stores === 0) {
      throw AppException.conflict("Import products and stores before sales or inventory");
    }
  }

  private async consume(db: Db, datasetId: string, fileType: ImportFileType, filePath: string) {
    const state = { accepted: 0, rejected: 0, samples: [] as RejectionSample[] };
    const batchSize = this.config.get("IMPORT_BATCH_SIZE");
    if (fileType === "PRODUCTS")
      await this.consumeProducts(db, datasetId, filePath, batchSize, state);
    else if (fileType === "STORES")
      await this.consumeStores(db, datasetId, filePath, batchSize, state);
    else if (fileType === "SALES")
      await this.consumeSales(db, datasetId, filePath, batchSize, state);
    else await this.consumeInventory(db, datasetId, filePath, batchSize, state);
    return state;
  }

  private async consumeProducts(
    db: Db,
    datasetId: string,
    filePath: string,
    batchSize: number,
    state: { accepted: number; rejected: number; samples: RejectionSample[] },
  ): Promise<void> {
    const existing = await loadExternalIds(db.product, datasetId);
    const categories = await loadNames(db, datasetId);
    const seen = new Set<string>();
    const pending: Array<ProductRow & { categoryId: string }> = [];

    for await (const { rowNumber, cells } of iterateDataRows(filePath, "PRODUCTS")) {
      const row = acceptRow("PRODUCTS", rowNumber, cells, state);
      if (!row || !isProduct(row)) continue;
      const duplicate = claimExternalId(seen, existing, row.externalId);
      if (duplicate) {
        recordRejection(state, { row: rowNumber, reason: duplicate });
        continue;
      }
      const categoryId = await categoryIdFor(db, datasetId, categories, row.category);
      pending.push({ ...row, categoryId });
      state.accepted += await flush(pending, false, batchSize, async (group) => {
        await db.product.createMany({
          data: group.map((item) => ({
            datasetId,
            externalId: item.externalId,
            name: item.name,
            categoryId: item.categoryId,
            unitPrice: item.unitPrice,
            unitCost: item.unitCost,
          })),
        });
        return group.length;
      });
    }
    state.accepted += await flush(pending, true, batchSize, async (group) => {
      await db.product.createMany({
        data: group.map((item) => ({
          datasetId,
          externalId: item.externalId,
          name: item.name,
          categoryId: item.categoryId,
          unitPrice: item.unitPrice,
          unitCost: item.unitCost,
        })),
      });
      return group.length;
    });
  }

  private async consumeStores(
    db: Db,
    datasetId: string,
    filePath: string,
    batchSize: number,
    state: { accepted: number; rejected: number; samples: RejectionSample[] },
  ): Promise<void> {
    const existing = await loadExternalIds(db.store, datasetId);
    const seen = new Set<string>();
    const pending: StoreRow[] = [];
    for await (const { rowNumber, cells } of iterateDataRows(filePath, "STORES")) {
      const row = acceptRow("STORES", rowNumber, cells, state);
      if (!row || !isStore(row)) continue;
      const duplicate = claimExternalId(seen, existing, row.externalId);
      if (duplicate) {
        recordRejection(state, { row: rowNumber, reason: duplicate });
        continue;
      }
      pending.push(row);
      state.accepted += await flush(pending, false, batchSize, (group) =>
        insertStores(db, datasetId, group),
      );
    }
    state.accepted += await flush(pending, true, batchSize, (group) =>
      insertStores(db, datasetId, group),
    );
  }

  private async consumeSales(
    db: Db,
    datasetId: string,
    filePath: string,
    batchSize: number,
    state: { accepted: number; rejected: number; samples: RejectionSample[] },
  ): Promise<void> {
    const stores = await loadExternalIds(db.store, datasetId);
    const products = await loadExternalIds(db.product, datasetId);
    const pending: Array<SalesRow & { storeId: string; productId: string }> = [];
    for await (const { rowNumber, cells } of iterateDataRows(filePath, "SALES")) {
      const row = acceptRow("SALES", rowNumber, cells, state);
      if (!row || !isSales(row)) continue;
      const resolved = resolveFact(row.storeExternalId, row.productExternalId, stores, products);
      if (!resolved.ok) {
        recordRejection(state, { row: rowNumber, reason: resolved.reason });
        continue;
      }
      pending.push({ ...row, storeId: resolved.storeId, productId: resolved.productId });
      state.accepted += await flush(pending, false, batchSize, (group) =>
        insertSales(db, datasetId, group),
      );
    }
    state.accepted += await flush(pending, true, batchSize, (group) =>
      insertSales(db, datasetId, group),
    );
  }

  private async consumeInventory(
    db: Db,
    datasetId: string,
    filePath: string,
    batchSize: number,
    state: { accepted: number; rejected: number; samples: RejectionSample[] },
  ): Promise<void> {
    const stores = await loadExternalIds(db.store, datasetId);
    const products = await loadExternalIds(db.product, datasetId);
    const pending: Array<InventoryRow & { storeId: string; productId: string }> = [];
    for await (const { rowNumber, cells } of iterateDataRows(filePath, "INVENTORY")) {
      const row = acceptRow("INVENTORY", rowNumber, cells, state);
      if (!row || !isInventory(row)) continue;
      const resolved = resolveFact(row.storeExternalId, row.productExternalId, stores, products);
      if (!resolved.ok) {
        recordRejection(state, { row: rowNumber, reason: resolved.reason });
        continue;
      }
      pending.push({ ...row, storeId: resolved.storeId, productId: resolved.productId });
      state.accepted += await flush(pending, false, batchSize, (group) =>
        insertInventory(db, datasetId, group),
      );
    }
    state.accepted += await flush(pending, true, batchSize, (group) =>
      insertInventory(db, datasetId, group),
    );
  }

  private async refreshCounts(db: Db, datasetId: string) {
    const [stores, categories, products, salesLines, inventorySnapshots, sales, inventory] =
      await Promise.all([
        db.store.count({ where: { datasetId } }),
        db.category.count({ where: { datasetId } }),
        db.product.count({ where: { datasetId } }),
        db.salesLine.count({ where: { datasetId } }),
        db.inventorySnapshot.count({ where: { datasetId } }),
        db.salesLine.aggregate({
          where: { datasetId },
          _min: { businessDate: true },
          _max: { businessDate: true },
        }),
        db.inventorySnapshot.aggregate({
          where: { datasetId },
          _min: { snapshotDate: true },
          _max: { snapshotDate: true },
        }),
      ]);
    const rowCounts: RowCounts = { stores, categories, products, salesLines, inventorySnapshots };
    const stamps = [
      sales._min.businessDate,
      sales._max.businessDate,
      inventory._min.snapshotDate,
      inventory._max.snapshotDate,
    ].filter((value): value is Date => value instanceof Date);
    const dateFrom =
      stamps.length > 0 ? new Date(Math.min(...stamps.map((value) => value.getTime()))) : null;
    const dateTo =
      stamps.length > 0 ? new Date(Math.max(...stamps.map((value) => value.getTime()))) : null;
    return db.dataset.update({
      where: { id: datasetId },
      data: {
        rowCounts,
        dateFrom,
        dateTo,
        status: statusAfterImport(rowCounts),
      },
    });
  }

  private async finishFailed(importRunId: string, message: string): Promise<void> {
    await this.prisma.importRun.update({
      where: { id: importRunId },
      data: { status: "FAILED", error: message, finishedAt: new Date() },
    });
  }
}

function acceptRow(
  fileType: ImportFileType,
  rowNumber: number,
  cells: string[],
  state: { rejected: number; samples: RejectionSample[] },
): ProductRow | StoreRow | SalesRow | InventoryRow | null {
  const zipped = zipRow(headersFor(fileType), cells);
  if ("error" in zipped) {
    recordRejection(state, { row: rowNumber, reason: zipped.error });
    return null;
  }
  const parsed = parseDataRow(fileType, zipped);
  if (!parsed.ok) {
    recordRejection(state, { row: rowNumber, reason: parsed.reason });
    return null;
  }
  return parsed.data;
}

function resolveFact(
  storeExternalId: string,
  productExternalId: string,
  stores: ReadonlyMap<string, string>,
  products: ReadonlyMap<string, string>,
): { ok: true; storeId: string; productId: string } | { ok: false; reason: string } {
  const storeId = resolveExternalId(stores, storeExternalId);
  const productId = resolveExternalId(products, productExternalId);
  if (storeId && productId) return { ok: true, storeId, productId };
  const reasons: string[] = [];
  if (!storeId) reasons.push(`unknown storeExternalId "${storeExternalId}"`);
  if (!productId) reasons.push(`unknown productExternalId "${productExternalId}"`);
  return { ok: false, reason: reasons.join("; ") };
}

async function categoryIdFor(
  db: Db,
  datasetId: string,
  categories: Map<string, string>,
  name: string,
): Promise<string> {
  const existing = categories.get(name);
  if (existing) return existing;
  const created = await db.category.create({
    data: { datasetId, name },
    select: { id: true },
  });
  categories.set(name, created.id);
  return created.id;
}

async function loadExternalIds(
  model: {
    findMany(args: {
      where: { datasetId: string };
      select: { id: true; externalId: true };
    }): Promise<Array<{ id: string; externalId: string }>>;
  },
  datasetId: string,
): Promise<Map<string, string>> {
  const rows = await model.findMany({
    where: { datasetId },
    select: { id: true, externalId: true },
  });
  return new Map(rows.map((row) => [row.externalId, row.id]));
}

async function loadNames(db: Db, datasetId: string): Promise<Map<string, string>> {
  const rows = await db.category.findMany({
    where: { datasetId },
    select: { id: true, name: true },
  });
  return new Map(rows.map((row) => [row.name, row.id]));
}

async function flush<T>(
  pending: T[],
  final: boolean,
  batchSize: number,
  insert: (group: T[]) => Promise<number>,
): Promise<number> {
  if (!final && pending.length < batchSize) return 0;
  const take = final ? pending.length : pending.length - (pending.length % batchSize);
  if (take === 0) return 0;
  let inserted = 0;
  for (const group of batch(pending.splice(0, take), batchSize)) {
    inserted += await insert(group);
  }
  return inserted;
}

function insertStores(db: Db, datasetId: string, group: StoreRow[]): Promise<number> {
  return db.store
    .createMany({
      data: group.map((item) => ({
        datasetId,
        externalId: item.externalId,
        name: item.name,
      })),
    })
    .then(() => group.length);
}

function insertSales(
  db: Db,
  datasetId: string,
  group: Array<SalesRow & { storeId: string; productId: string }>,
): Promise<number> {
  return db.salesLine
    .createMany({
      data: group.map((item) => ({
        datasetId,
        businessDate: utcDate(item.businessDate),
        storeId: item.storeId,
        productId: item.productId,
        quantity: item.quantity,
        netAmount: item.netAmount,
        grossAmount: item.grossAmount,
        checkRef: item.checkRef,
      })),
    })
    .then(() => group.length);
}

function insertInventory(
  db: Db,
  datasetId: string,
  group: Array<InventoryRow & { storeId: string; productId: string }>,
): Promise<number> {
  return db.inventorySnapshot
    .createMany({
      data: group.map((item) => ({
        datasetId,
        snapshotDate: utcDate(item.snapshotDate),
        storeId: item.storeId,
        productId: item.productId,
        onHandQty: item.onHandQty,
        reorderLevel: item.reorderLevel,
      })),
    })
    .then(() => group.length);
}

function isProduct(row: ProductRow | StoreRow | SalesRow | InventoryRow): row is ProductRow {
  return "category" in row;
}

function isStore(row: ProductRow | StoreRow | SalesRow | InventoryRow): row is StoreRow {
  return "name" in row && !("category" in row) && !("checkRef" in row);
}

function isSales(row: ProductRow | StoreRow | SalesRow | InventoryRow): row is SalesRow {
  return "checkRef" in row;
}

function isInventory(row: ProductRow | StoreRow | SalesRow | InventoryRow): row is InventoryRow {
  return "onHandQty" in row;
}

function safeErrorMessage(error: unknown): string {
  const code = prismaCode(error);
  if (code) return `Import failed (${code})`;
  return "Import failed while writing rows";
}

function prismaCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("code" in error)) return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && /^P\d{4}$/.test(code) ? code : null;
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "Error";
}
