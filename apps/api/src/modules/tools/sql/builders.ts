import { Prisma } from "../../../generated/prisma/client";

import { datasetFilter, limitClause, periodFilter, storeFilter } from "./sql-fragments";

export type PeriodBound = { from: string; to: string };

export function buildSalesSummarySql(input: {
  datasetId: string;
  period: PeriodBound;
  storeIds?: string[];
  groupBy: "day" | "week" | "month" | "store";
  limit: number;
}): Prisma.Sql {
  if (input.groupBy === "store") {
    return Prisma.sql`
      SELECT
        s.id AS "storeId",
        s."externalId" AS "storeExternalId",
        s.name AS "storeName",
        SUM(sl.quantity)::float8 AS quantity,
        SUM(sl."netAmount")::float8 AS "netRevenue"
      FROM sandbox."SalesLine" sl
      INNER JOIN sandbox."Store" s ON s.id = sl."storeId"
      WHERE ${datasetFilter("sl", input.datasetId)}
        ${periodFilter("sl", "businessDate", input.period.from, input.period.to)}
        ${storeFilter("sl", input.storeIds)}
      GROUP BY s.id, s."externalId", s.name
      ORDER BY SUM(sl."netAmount") DESC
      ${limitClause(input.limit)}
    `;
  }

  const bucket =
    input.groupBy === "day"
      ? Prisma.sql`sl."businessDate"`
      : input.groupBy === "week"
        ? Prisma.sql`date_trunc('week', sl."businessDate")::date`
        : Prisma.sql`date_trunc('month', sl."businessDate")::date`;

  return Prisma.sql`
    SELECT
      ${bucket} AS bucket,
      SUM(sl.quantity)::float8 AS quantity,
      SUM(sl."netAmount")::float8 AS "netRevenue"
    FROM sandbox."SalesLine" sl
    WHERE ${datasetFilter("sl", input.datasetId)}
      ${periodFilter("sl", "businessDate", input.period.from, input.period.to)}
      ${storeFilter("sl", input.storeIds)}
    GROUP BY 1
    ORDER BY 1 ASC
    ${limitClause(input.limit)}
  `;
}

export function buildTopSellersSql(input: {
  datasetId: string;
  period: PeriodBound;
  storeIds?: string[];
  metric: "quantity" | "netRevenue";
  limit: number;
}): Prisma.Sql {
  const order =
    input.metric === "quantity"
      ? Prisma.sql`SUM(sl.quantity) DESC`
      : Prisma.sql`SUM(sl."netAmount") DESC`;

  return Prisma.sql`
    SELECT
      p.id AS "productId",
      p."externalId" AS "productExternalId",
      p.name AS "productName",
      c.name AS category,
      SUM(sl.quantity)::float8 AS quantity,
      SUM(sl."netAmount")::float8 AS "netRevenue"
    FROM sandbox."SalesLine" sl
    INNER JOIN sandbox."Product" p ON p.id = sl."productId"
    INNER JOIN sandbox."Category" c ON c.id = p."categoryId"
    WHERE ${datasetFilter("sl", input.datasetId)}
      ${periodFilter("sl", "businessDate", input.period.from, input.period.to)}
      ${storeFilter("sl", input.storeIds)}
    GROUP BY p.id, p."externalId", p.name, c.name
    ORDER BY ${order}
    ${limitClause(input.limit)}
  `;
}

export function buildRevenueByCategorySql(input: {
  datasetId: string;
  period: PeriodBound;
  storeIds?: string[];
  limit: number;
}): Prisma.Sql {
  return Prisma.sql`
    SELECT
      c.id AS "categoryId",
      c.name AS category,
      SUM(sl.quantity)::float8 AS quantity,
      SUM(sl."netAmount")::float8 AS "netRevenue"
    FROM sandbox."SalesLine" sl
    INNER JOIN sandbox."Product" p ON p.id = sl."productId"
    INNER JOIN sandbox."Category" c ON c.id = p."categoryId"
    WHERE ${datasetFilter("sl", input.datasetId)}
      ${periodFilter("sl", "businessDate", input.period.from, input.period.to)}
      ${storeFilter("sl", input.storeIds)}
    GROUP BY c.id, c.name
    ORDER BY SUM(sl."netAmount") DESC
    ${limitClause(input.limit)}
  `;
}

export function buildProductTrendSql(input: {
  datasetId: string;
  period: PeriodBound;
  productId: string;
  granularity: "day" | "week" | "month";
  limit: number;
}): Prisma.Sql {
  const bucket =
    input.granularity === "day"
      ? Prisma.sql`sl."businessDate"`
      : input.granularity === "week"
        ? Prisma.sql`date_trunc('week', sl."businessDate")::date`
        : Prisma.sql`date_trunc('month', sl."businessDate")::date`;

  return Prisma.sql`
    SELECT
      ${bucket} AS bucket,
      SUM(sl.quantity)::float8 AS quantity,
      SUM(sl."netAmount")::float8 AS "netRevenue"
    FROM sandbox."SalesLine" sl
    WHERE ${datasetFilter("sl", input.datasetId)}
      AND sl."productId" = ${input.productId}::uuid
      ${periodFilter("sl", "businessDate", input.period.from, input.period.to)}
    GROUP BY 1
    ORDER BY 1 ASC
    ${limitClause(input.limit)}
  `;
}

export function buildDecliningProductsSql(input: {
  datasetId: string;
  current: PeriodBound;
  comparison: PeriodBound;
  minBaseline: number;
  limit: number;
}): Prisma.Sql {
  return Prisma.sql`
    WITH current_period AS (
      SELECT
        sl."productId",
        SUM(sl."netAmount")::float8 AS revenue
      FROM sandbox."SalesLine" sl
      WHERE ${datasetFilter("sl", input.datasetId)}
        ${periodFilter("sl", "businessDate", input.current.from, input.current.to)}
      GROUP BY sl."productId"
    ),
    comparison_period AS (
      SELECT
        sl."productId",
        SUM(sl."netAmount")::float8 AS revenue
      FROM sandbox."SalesLine" sl
      WHERE ${datasetFilter("sl", input.datasetId)}
        ${periodFilter("sl", "businessDate", input.comparison.from, input.comparison.to)}
      GROUP BY sl."productId"
    )
    SELECT
      p.id AS "productId",
      p."externalId" AS "productExternalId",
      p.name AS "productName",
      c.name AS category,
      cp.revenue AS "comparisonRevenue",
      cur.revenue AS "currentRevenue",
      (cur.revenue - cp.revenue)::float8 AS "revenueChange",
      CASE
        WHEN cp.revenue = 0 THEN NULL
        ELSE ((cur.revenue - cp.revenue) / cp.revenue * 100)::float8
      END AS "pctChange"
    FROM comparison_period cp
    INNER JOIN current_period cur ON cur."productId" = cp."productId"
    INNER JOIN sandbox."Product" p ON p.id = cp."productId"
    INNER JOIN sandbox."Category" c ON c.id = p."categoryId"
    WHERE cp.revenue >= ${input.minBaseline}
      AND cur.revenue < cp.revenue
    ORDER BY "pctChange" ASC NULLS LAST, "revenueChange" ASC
    ${limitClause(input.limit)}
  `;
}

export function buildLowStockSql(input: {
  datasetId: string;
  asOfDate: string;
  storeIds?: string[];
  mode: { kind: "threshold"; value: number } | { kind: "reorderLevel" };
  limit: number;
}): Prisma.Sql {
  const predicate =
    input.mode.kind === "threshold"
      ? Prisma.sql`inv."onHandQty" < ${input.mode.value}`
      : Prisma.sql`inv."onHandQty" < inv."reorderLevel"`;

  return Prisma.sql`
    SELECT
      inv."snapshotDate" AS "snapshotDate",
      s.id AS "storeId",
      s."externalId" AS "storeExternalId",
      s.name AS "storeName",
      p.id AS "productId",
      p."externalId" AS "productExternalId",
      p.name AS "productName",
      inv."onHandQty"::float8 AS "onHandQty",
      inv."reorderLevel"::float8 AS "reorderLevel"
    FROM sandbox."InventorySnapshot" inv
    INNER JOIN sandbox."Store" s ON s.id = inv."storeId"
    INNER JOIN sandbox."Product" p ON p.id = inv."productId"
    WHERE ${datasetFilter("inv", input.datasetId)}
      AND inv."snapshotDate" = ${input.asOfDate}::date
      ${storeFilter("inv", input.storeIds)}
      AND ${predicate}
    ORDER BY inv."onHandQty" ASC, p.name ASC
    ${limitClause(input.limit)}
  `;
}

export function buildLatestInventoryDateSql(datasetId: string, storeIds?: string[]): Prisma.Sql {
  return Prisma.sql`
    SELECT MAX(inv."snapshotDate")::date AS "snapshotDate"
    FROM sandbox."InventorySnapshot" inv
    WHERE ${datasetFilter("inv", datasetId)}
      ${storeFilter("inv", storeIds)}
  `;
}

export function buildDescribeDatasetSql(datasetId: string): {
  dataset: Prisma.Sql;
  stores: Prisma.Sql;
  categories: Prisma.Sql;
} {
  return {
    dataset: Prisma.sql`
      SELECT
        d.id,
        d.name,
        d.status,
        d."dateFrom"::date AS "dateFrom",
        d."dateTo"::date AS "dateTo",
        d."rowCounts"
      FROM app."Dataset" d
      WHERE d.id = ${datasetId}::uuid
        AND d."deletedAt" IS NULL
    `,
    stores: Prisma.sql`
      SELECT s.id, s."externalId", s.name
      FROM sandbox."Store" s
      WHERE ${datasetFilter("s", datasetId)}
      ORDER BY s.name ASC
    `,
    categories: Prisma.sql`
      SELECT c.id, c.name
      FROM sandbox."Category" c
      WHERE ${datasetFilter("c", datasetId)}
      ORDER BY c.name ASC
    `,
  };
}

export function buildFindProductSql(input: {
  datasetId: string;
  productId?: string;
  productName?: string;
}): Prisma.Sql {
  if (input.productId) {
    return Prisma.sql`
      SELECT p.id, p.name, p."externalId"
      FROM sandbox."Product" p
      WHERE ${datasetFilter("p", input.datasetId)}
        AND p.id = ${input.productId}::uuid
      LIMIT 1
    `;
  }
  return Prisma.sql`
    SELECT p.id, p.name, p."externalId"
    FROM sandbox."Product" p
    WHERE ${datasetFilter("p", input.datasetId)}
      AND lower(p.name) = lower(${input.productName ?? ""})
    LIMIT 1
  `;
}
