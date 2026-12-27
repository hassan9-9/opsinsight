import { Prisma } from "../../../generated/prisma/client";

/** Always-required dataset filter. Callers never omit this. */
export function datasetFilter(alias: string, datasetId: string): Prisma.Sql {
  return Prisma.sql`${Prisma.raw(`"${alias}"`)}."datasetId" = ${datasetId}::uuid`;
}

export function storeFilter(alias: string, storeIds: string[] | undefined): Prisma.Sql {
  if (!storeIds || storeIds.length === 0) return Prisma.empty;
  return Prisma.sql`AND ${Prisma.raw(`"${alias}"`)}."storeId" IN (${Prisma.join(
    storeIds.map((id) => Prisma.sql`${id}::uuid`),
  )})`;
}

export function periodFilter(alias: string, column: string, from: string, to: string): Prisma.Sql {
  return Prisma.sql`AND ${Prisma.raw(`"${alias}"."${column}"`)} >= ${from}::date
    AND ${Prisma.raw(`"${alias}"."${column}"`)} <= ${to}::date`;
}

export function limitClause(limit: number): Prisma.Sql {
  return Prisma.sql`LIMIT ${limit}`;
}
