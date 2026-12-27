import { z } from "zod";

import { isoDateSchema } from "./datasets.js";

/**
 * Shared tool contracts. Argument schemas for each tool live here so the API and (later)
 * the web can agree on shapes. SQL builders stay in the API.
 */

export const periodPresetSchema = z.enum(["last_month", "last_quarter", "last_12_weeks", "ytd"]);
export type PeriodPreset = z.infer<typeof periodPresetSchema>;

export const periodRangeSchema = z
  .object({
    from: isoDateSchema,
    to: isoDateSchema,
  })
  .strict()
  .refine((value) => value.from <= value.to, {
    message: "period.from must be on or before period.to",
  });
export type PeriodRange = z.infer<typeof periodRangeSchema>;

/** ISO range or a named preset resolved against the dataset's dateTo (never against today). */
export const periodInputSchema = z.union([periodRangeSchema, periodPresetSchema]);
export type PeriodInput = z.infer<typeof periodInputSchema>;

export const toolColumnTypeSchema = z.enum(["string", "number", "date", "boolean"]);
export type ToolColumnType = z.infer<typeof toolColumnTypeSchema>;

export const toolColumnSchema = z
  .object({
    key: z.string().min(1),
    label: z.string().min(1),
    type: toolColumnTypeSchema,
  })
  .strict();
export type ToolColumn = z.infer<typeof toolColumnSchema>;

export const toolResultMetaSchema = z
  .object({
    period: periodRangeSchema.nullable(),
    storeScope: z.enum(["all", "filtered"]),
    rowCount: z.number().int().nonnegative(),
    truncated: z.boolean(),
    durationMs: z.number().int().nonnegative(),
  })
  .strict();
export type ToolResultMeta = z.infer<typeof toolResultMetaSchema>;

export const toolResultSchema = z
  .object({
    columns: z.array(toolColumnSchema),
    rows: z.array(z.record(z.string(), z.unknown())),
    meta: toolResultMetaSchema,
  })
  .strict();
export type ToolResult = z.infer<typeof toolResultSchema>;

export const toolSourceSchema = z.enum(["chat", "report", "debug"]);
export type ToolSource = z.infer<typeof toolSourceSchema>;

export const storeIdsSchema = z.array(z.string().uuid()).max(50).optional();

export const describeDatasetArgsSchema = z.object({}).strict();
export type DescribeDatasetArgs = z.infer<typeof describeDatasetArgsSchema>;

export const salesSummaryArgsSchema = z
  .object({
    period: periodInputSchema,
    storeIds: storeIdsSchema,
    groupBy: z.enum(["day", "week", "month", "store"]),
  })
  .strict();
export type SalesSummaryArgs = z.infer<typeof salesSummaryArgsSchema>;

export const topSellersArgsSchema = z
  .object({
    period: periodInputSchema,
    storeIds: storeIdsSchema,
    limit: z.number().int().min(1).max(200).optional(),
    metric: z.enum(["quantity", "netRevenue"]).default("netRevenue"),
  })
  .strict();
export type TopSellersArgs = z.infer<typeof topSellersArgsSchema>;

export const revenueByCategoryArgsSchema = z
  .object({
    period: periodInputSchema,
    storeIds: storeIdsSchema,
  })
  .strict();
export type RevenueByCategoryArgs = z.infer<typeof revenueByCategoryArgsSchema>;

export const productTrendArgsSchema = z
  .object({
    productId: z.string().uuid().optional(),
    productName: z.string().trim().min(1).max(200).optional(),
    granularity: z.enum(["day", "week", "month"]),
    period: periodInputSchema,
  })
  .strict()
  .refine((value) => Boolean(value.productId) !== Boolean(value.productName), {
    message: "Provide exactly one of productId or productName",
  });
export type ProductTrendArgs = z.infer<typeof productTrendArgsSchema>;

export const decliningProductsArgsSchema = z
  .object({
    currentPeriod: periodInputSchema,
    comparisonPeriod: periodInputSchema,
    minBaseline: z.number().nonnegative(),
    limit: z.number().int().min(1).max(200).optional(),
  })
  .strict();
export type DecliningProductsArgs = z.infer<typeof decliningProductsArgsSchema>;

export const lowStockArgsSchema = z
  .object({
    asOfDate: isoDateSchema.optional(),
    storeIds: storeIdsSchema,
    threshold: z.number().nonnegative().optional(),
    reorderLevel: z.literal(true).optional(),
  })
  .strict()
  .refine((value) => value.threshold !== undefined || value.reorderLevel === true, {
    message: "Provide threshold or reorderLevel: true",
  })
  .refine((value) => !(value.threshold !== undefined && value.reorderLevel === true), {
    message: "Provide either threshold or reorderLevel, not both",
  });
export type LowStockArgs = z.infer<typeof lowStockArgsSchema>;

export const toolExecuteRequestSchema = z
  .object({
    args: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();
export type ToolExecuteRequest = z.infer<typeof toolExecuteRequestSchema>;
