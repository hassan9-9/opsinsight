import { z } from "zod";

import { isoDateSchema } from "./datasets.js";

/** Weekly management report contracts shared by the API and (later) the web app. */

export const reportStatusSchema = z.enum(["QUEUED", "RUNNING", "DONE", "FAILED"]);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

export const reportKpiMoneyRowSchema = z
  .object({
    label: z.string(),
    netRevenue: z.number(),
    quantity: z.number(),
  })
  .strict();

export const reportKpiProductRowSchema = z
  .object({
    productName: z.string(),
    category: z.string().optional(),
    netRevenue: z.number().optional(),
    quantity: z.number().optional(),
    pctChange: z.number().optional(),
    currentRevenue: z.number().optional(),
    comparisonRevenue: z.number().optional(),
  })
  .strict();

export const reportKpiCategoryRowSchema = z
  .object({
    category: z.string(),
    netRevenue: z.number(),
    quantity: z.number(),
  })
  .strict();

export const reportKpiLowStockRowSchema = z
  .object({
    productName: z.string(),
    storeName: z.string(),
    onHandQty: z.number(),
    reorderLevel: z.number(),
    snapshotDate: z.string().optional(),
  })
  .strict();

export const reportKpiDailyRowSchema = z
  .object({
    bucket: z.string(),
    netRevenue: z.number(),
    quantity: z.number(),
  })
  .strict();

export const kpisSchema = z
  .object({
    weekStart: isoDateSchema,
    weekEnd: isoDateSchema,
    previousWeekStart: isoDateSchema,
    previousWeekEnd: isoDateSchema,
    headline: z
      .object({
        netSales: z.number(),
        quantity: z.number(),
        averageTicket: z.number().nullable(),
        previousNetSales: z.number(),
        wowNetSalesChange: z.number(),
        wowNetSalesPct: z.number().nullable(),
      })
      .strict(),
    daily: z.array(reportKpiDailyRowSchema),
    topSellers: z.array(reportKpiProductRowSchema),
    decliningProducts: z.array(reportKpiProductRowSchema),
    categories: z.array(reportKpiCategoryRowSchema),
    lowStock: z.array(reportKpiLowStockRowSchema),
  })
  .strict();
export type Kpis = z.infer<typeof kpisSchema>;

export const createReportRequestSchema = z
  .object({
    weekStart: isoDateSchema.optional(),
    regenerate: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.weekStart === undefined || isMonday(value.weekStart), {
    message: "weekStart must be a Monday (YYYY-MM-DD)",
    path: ["weekStart"],
  });
export type CreateReportRequest = z.infer<typeof createReportRequestSchema>;

export const retryReportRequestSchema = z.object({}).strict();
export type RetryReportRequest = z.infer<typeof retryReportRequestSchema>;

export const reportSummarySchema = z
  .object({
    id: z.string().uuid(),
    datasetId: z.string().uuid(),
    datasetName: z.string().optional(),
    weekStart: isoDateSchema,
    status: reportStatusSchema,
    jobId: z.string().nullable(),
    error: z.string().nullable(),
    createdAt: z.string().datetime(),
    finishedAt: z.string().datetime().nullable(),
  })
  .strict();
export type ReportSummary = z.infer<typeof reportSummarySchema>;

export const reportDetailSchema = reportSummarySchema
  .extend({
    kpis: kpisSchema.nullable(),
    contentMd: z.string().nullable(),
  })
  .strict();
export type ReportDetail = z.infer<typeof reportDetailSchema>;

function isMonday(isoDate: string): boolean {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return false;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 1;
}
