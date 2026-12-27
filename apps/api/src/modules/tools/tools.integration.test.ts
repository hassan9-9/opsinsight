import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../generated/prisma/client";
import { resolvePeriod } from "./period";
import {
  buildDecliningProductsSql,
  buildLowStockSql,
  buildLatestInventoryDateSql,
  buildRevenueByCategorySql,
  buildSalesSummarySql,
  buildTopSellersSql,
} from "./sql/builders";

/**
 * Runs against the seeded demo database. Opt in with RUN_TOOL_INTEGRATION=1 so CI without a
 * seeded Postgres stays green. Locally: seed once, then set the env var and run the API tests.
 * Loads `apps/api/.env` via dotenv when present.
 */
const enabled = process.env.RUN_TOOL_INTEGRATION === "1";
const DEMO_DATASET_ID = "00000000-0000-4000-8000-000000000001";

describe.runIf(enabled)("tool SQL against the seeded dataset", () => {
  let prisma: PrismaClient | undefined;
  const dataset = { dateFrom: "2025-01-01", dateTo: "2025-12-31" };

  beforeAll(() => {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is required for tool integration tests");
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: url, connectionTimeoutMillis: 5_000, max: 4 }),
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("answers the five reference questions with non-empty shaped rows", async () => {
    const lastMonth = resolvePeriod("last_month", dataset);
    const lastQuarter = resolvePeriod("last_quarter", dataset);
    const last12Weeks = resolvePeriod("last_12_weeks", dataset);
    const q2 = { from: "2025-04-01", to: "2025-06-30" };

    if (!prisma) throw new Error("Prisma client was not created");

    const downtown = await prisma.store.findFirst({
      where: { datasetId: DEMO_DATASET_ID, name: { contains: "Downtown" } },
      select: { id: true },
    });
    expect(downtown).toBeTruthy();

    const top = await prisma.$queryRaw<Array<Record<string, unknown>>>(
      buildTopSellersSql({
        datasetId: DEMO_DATASET_ID,
        period: lastMonth,
        metric: "netRevenue",
        limit: 10,
      }),
    );
    expect(top.length).toBeGreaterThan(0);
    expect(top.length).toBeLessThanOrEqual(10);
    expect(top[0]).toHaveProperty("productName");
    expect(top[0]).toHaveProperty("netRevenue");

    const declining = await prisma.$queryRaw<Array<Record<string, unknown>>>(
      buildDecliningProductsSql({
        datasetId: DEMO_DATASET_ID,
        current: lastQuarter,
        comparison: q2,
        minBaseline: 1,
        limit: 20,
      }),
    );
    expect(declining.length).toBeGreaterThan(0);
    expect(declining[0]).toHaveProperty("pctChange");

    const byCategory = await prisma.$queryRaw<Array<Record<string, unknown>>>(
      buildRevenueByCategorySql({
        datasetId: DEMO_DATASET_ID,
        period: q2,
        limit: 50,
      }),
    );
    expect(byCategory.length).toBeGreaterThan(0);
    expect(byCategory[0]).toHaveProperty("category");
    expect(byCategory[0]).toHaveProperty("netRevenue");

    const latest = await prisma.$queryRaw<Array<{ snapshotDate: Date | string | null }>>(
      buildLatestInventoryDateSql(DEMO_DATASET_ID),
    );
    const asOf =
      latest[0]?.snapshotDate instanceof Date
        ? latest[0].snapshotDate.toISOString().slice(0, 10)
        : String(latest[0]?.snapshotDate);
    expect(asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const low = await prisma.$queryRaw<Array<Record<string, unknown>>>(
      buildLowStockSql({
        datasetId: DEMO_DATASET_ID,
        asOfDate: asOf,
        mode: { kind: "reorderLevel" },
        limit: 50,
      }),
    );
    expect(low.length).toBeGreaterThan(0);
    expect(low[0]).toHaveProperty("onHandQty");
    expect(low[0]).toHaveProperty("reorderLevel");

    const weekly = await prisma.$queryRaw<Array<Record<string, unknown>>>(
      buildSalesSummarySql({
        datasetId: DEMO_DATASET_ID,
        period: last12Weeks,
        storeIds: [downtown!.id],
        groupBy: "week",
        limit: 50,
      }),
    );
    expect(weekly.length).toBeGreaterThan(0);
    expect(weekly[0]).toHaveProperty("bucket");
    expect(weekly[0]).toHaveProperty("netRevenue");
  });
});
