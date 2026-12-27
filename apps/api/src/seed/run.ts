import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcrypt";
import { z } from "zod";

import { PrismaClient } from "../generated/prisma/client";
import { BCRYPT_ROUNDS } from "../modules/auth/password";
import { DEMO_CATEGORIES, DEMO_PRODUCTS, DEMO_STORES, planLinesForCombo } from "./demo-catalog";
import {
  DEMO_DATASET_NAME,
  DEMO_FROM,
  DEMO_TO,
  SALES_INSERT_BATCH_SIZE,
  batch,
  eachMonday,
  eachUtcDay,
  formatUtcDate,
  inventoryQuantity,
} from "./demo-patterns";

const DEMO_DATASET_ID = "00000000-0000-4000-8000-000000000001";

const seedEnvSchema = z.object({
  DATABASE_URL: z.string().url().startsWith("postgres"),
  DIRECT_URL: z.string().url().startsWith("postgres").optional(),
  SEED_ADMIN_EMAIL: z.string().email(),
  SEED_ADMIN_PASSWORD: z.string().min(8),
});

type SalesInsert = {
  datasetId: string;
  businessDate: Date;
  storeId: string;
  productId: string;
  quantity: string;
  netAmount: string;
  grossAmount: string;
  checkRef: string;
};

type SnapshotInsert = {
  datasetId: string;
  snapshotDate: Date;
  storeId: string;
  productId: string;
  onHandQty: string;
  reorderLevel: string;
};

function createSeedClient(databaseUrl: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString: databaseUrl, max: 4 });
  return new PrismaClient({ adapter });
}

async function main(): Promise<void> {
  const parsed = seedEnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
    SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL,
    SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD,
  });
  if (!parsed.success) {
    console.error(
      "Seed environment is invalid. Set DATABASE_URL, SEED_ADMIN_EMAIL, and SEED_ADMIN_PASSWORD (at least 8 characters).",
    );
    process.exitCode = 1;
    return;
  }
  const env = parsed.data;
  const prisma = createSeedClient(env.DIRECT_URL ?? env.DATABASE_URL);

  try {
    const passwordHash = await hash(env.SEED_ADMIN_PASSWORD, BCRYPT_ROUNDS);
    const admin = await prisma.user.upsert({
      where: { email: env.SEED_ADMIN_EMAIL },
      create: {
        email: env.SEED_ADMIN_EMAIL,
        passwordHash,
        role: "ADMIN",
        isActive: true,
      },
      update: {
        passwordHash,
        role: "ADMIN",
        isActive: true,
        deletedAt: null,
      },
    });

    await prisma.dataset.upsert({
      where: { id: DEMO_DATASET_ID },
      create: {
        id: DEMO_DATASET_ID,
        name: DEMO_DATASET_NAME,
        source: "SEED",
        status: "IMPORTING",
        createdById: admin.id,
      },
      update: {
        name: DEMO_DATASET_NAME,
        source: "SEED",
        status: "IMPORTING",
        createdById: admin.id,
        deletedAt: null,
      },
    });

    const categoryIds = new Map<string, string>();
    for (const category of DEMO_CATEGORIES) {
      const saved = await prisma.category.upsert({
        where: { datasetId_name: { datasetId: DEMO_DATASET_ID, name: category.name } },
        create: { datasetId: DEMO_DATASET_ID, name: category.name },
        update: { name: category.name },
      });
      categoryIds.set(category.name, saved.id);
    }

    const storeIds = new Map<string, string>();
    for (const store of DEMO_STORES) {
      const saved = await prisma.store.upsert({
        where: {
          datasetId_externalId: { datasetId: DEMO_DATASET_ID, externalId: store.externalId },
        },
        create: {
          datasetId: DEMO_DATASET_ID,
          externalId: store.externalId,
          name: store.name,
        },
        update: { name: store.name },
      });
      storeIds.set(store.externalId, saved.id);
    }

    const productIds = new Map<string, string>();
    for (const product of DEMO_PRODUCTS) {
      const categoryId = categoryIds.get(product.categoryName);
      if (!categoryId) {
        throw new Error(`Missing category for ${product.name}`);
      }
      const saved = await prisma.product.upsert({
        where: {
          datasetId_externalId: { datasetId: DEMO_DATASET_ID, externalId: product.externalId },
        },
        create: {
          datasetId: DEMO_DATASET_ID,
          externalId: product.externalId,
          name: product.name,
          categoryId,
          unitPrice: product.unitPrice,
          unitCost: product.unitCost,
        },
        update: {
          name: product.name,
          categoryId,
          unitPrice: product.unitPrice,
          unitCost: product.unitCost,
        },
      });
      productIds.set(product.externalId, saved.id);
    }

    // Sales and inventory have no natural unique key, so a re-seed replaces them (ADR-0016).
    await prisma.salesLine.deleteMany({ where: { datasetId: DEMO_DATASET_ID } });
    await prisma.inventorySnapshot.deleteMany({ where: { datasetId: DEMO_DATASET_ID } });

    const days = eachUtcDay(DEMO_FROM, DEMO_TO);
    const salesCount = await insertSales(prisma, days, storeIds, productIds);
    const snapshotCount = await insertSnapshots(prisma, storeIds, productIds);

    const rowCounts = {
      stores: DEMO_STORES.length,
      categories: DEMO_CATEGORIES.length,
      products: DEMO_PRODUCTS.length,
      salesLines: salesCount,
      inventorySnapshots: snapshotCount,
    };

    await prisma.dataset.update({
      where: { id: DEMO_DATASET_ID },
      data: {
        status: "READY",
        dateFrom: DEMO_FROM,
        dateTo: DEMO_TO,
        rowCounts,
      },
    });

    const dateFrom = formatUtcDate(DEMO_FROM);
    const dateTo = formatUtcDate(DEMO_TO);
    console.log(`Demo dataset "${DEMO_DATASET_NAME}" is READY`);
    console.log(`  date range: ${dateFrom} .. ${dateTo}`);
    console.log(`  stores: ${rowCounts.stores}`);
    console.log(`  categories: ${rowCounts.categories}`);
    console.log(`  products: ${rowCounts.products}`);
    console.log(`  sales lines: ${rowCounts.salesLines}`);
    console.log(`  inventory snapshots: ${rowCounts.inventorySnapshots}`);
  } finally {
    await prisma.$disconnect();
  }
}

async function insertSales(
  prisma: PrismaClient,
  days: Date[],
  storeIds: Map<string, string>,
  productIds: Map<string, string>,
): Promise<number> {
  const pending: SalesInsert[] = [];
  let inserted = 0;

  const flush = async (final: boolean): Promise<void> => {
    while (pending.length >= SALES_INSERT_BATCH_SIZE || (final && pending.length > 0)) {
      const group = pending.splice(0, SALES_INSERT_BATCH_SIZE);
      await prisma.salesLine.createMany({ data: group });
      inserted += group.length;
      if (inserted % 50_000 < group.length) {
        console.log(`  inserted ${inserted} sales lines`);
      }
      if (!final) break;
    }
  };

  for (let dayIndex = 0; dayIndex < days.length; dayIndex += 1) {
    const day = days[dayIndex];
    if (!day) continue;
    for (let storeIndex = 0; storeIndex < DEMO_STORES.length; storeIndex += 1) {
      const store = DEMO_STORES[storeIndex];
      const storeId = store ? storeIds.get(store.externalId) : undefined;
      if (!store || !storeId) continue;
      for (let productIndex = 0; productIndex < DEMO_PRODUCTS.length; productIndex += 1) {
        const product = DEMO_PRODUCTS[productIndex];
        const productId = product ? productIds.get(product.externalId) : undefined;
        if (!product || !productId) continue;
        for (const line of planLinesForCombo({
          day,
          dayIndex,
          dayCount: days.length,
          storeIndex,
          productIndex,
          storeExternalId: store.externalId,
          productExternalId: product.externalId,
        })) {
          pending.push({
            datasetId: DEMO_DATASET_ID,
            businessDate: day,
            storeId,
            productId,
            quantity: line.quantity,
            netAmount: line.netAmount,
            grossAmount: line.grossAmount,
            checkRef: line.checkRef,
          });
          if (pending.length >= SALES_INSERT_BATCH_SIZE) await flush(false);
        }
      }
    }
  }
  await flush(true);
  return inserted;
}

async function insertSnapshots(
  prisma: PrismaClient,
  storeIds: Map<string, string>,
  productIds: Map<string, string>,
): Promise<number> {
  const weeks = eachMonday(DEMO_FROM, DEMO_TO);
  const rows: SnapshotInsert[] = [];
  for (let weekIndex = 0; weekIndex < weeks.length; weekIndex += 1) {
    const snapshotDate = weeks[weekIndex];
    if (!snapshotDate) continue;
    for (let storeIndex = 0; storeIndex < DEMO_STORES.length; storeIndex += 1) {
      const store = DEMO_STORES[storeIndex];
      const storeId = store ? storeIds.get(store.externalId) : undefined;
      if (!store || !storeId) continue;
      for (let productIndex = 0; productIndex < DEMO_PRODUCTS.length; productIndex += 1) {
        const product = DEMO_PRODUCTS[productIndex];
        const productId = product ? productIds.get(product.externalId) : undefined;
        if (!product || !productId) continue;
        const quantities = inventoryQuantity({
          productIndex,
          storeIndex,
          weekIndex,
          weekCount: weeks.length,
        });
        rows.push({
          datasetId: DEMO_DATASET_ID,
          snapshotDate,
          storeId,
          productId,
          onHandQty: quantities.onHandQty,
          reorderLevel: quantities.reorderLevel,
        });
      }
    }
  }

  let inserted = 0;
  for (const group of batch(rows, SALES_INSERT_BATCH_SIZE)) {
    await prisma.inventorySnapshot.createMany({ data: group });
    inserted += group.length;
  }
  return inserted;
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Seed failed";
  console.error(message);
  process.exitCode = 1;
});
