import { z } from "zod";

/** Dataset and import contracts. Row-level CSV schemas stay in the API ingest module. */

export const datasetSourceSchema = z.enum(["SEED", "CSV", "EIH"]);
export type DatasetSource = z.infer<typeof datasetSourceSchema>;

export const datasetStatusSchema = z.enum(["IMPORTING", "READY", "FAILED", "ARCHIVED"]);
export type DatasetStatus = z.infer<typeof datasetStatusSchema>;

export const importFileTypeSchema = z.enum(["PRODUCTS", "STORES", "SALES", "INVENTORY"]);
export type ImportFileType = z.infer<typeof importFileTypeSchema>;

export const importRunStatusSchema = z.enum(["RUNNING", "SUCCEEDED", "FAILED"]);
export type ImportRunStatus = z.infer<typeof importRunStatusSchema>;

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const rowCountsSchema = z
  .object({
    stores: z.number().int().nonnegative(),
    categories: z.number().int().nonnegative(),
    products: z.number().int().nonnegative(),
    salesLines: z.number().int().nonnegative(),
    inventorySnapshots: z.number().int().nonnegative(),
  })
  .strict();
export type RowCounts = z.infer<typeof rowCountsSchema>;

export const datasetSummarySchema = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    source: datasetSourceSchema,
    status: datasetStatusSchema,
    rowCounts: rowCountsSchema.nullable(),
    dateFrom: isoDateSchema.nullable(),
    dateTo: isoDateSchema.nullable(),
    createdAt: z.string().datetime(),
  })
  .strict();
export type DatasetSummary = z.infer<typeof datasetSummarySchema>;

export const createDatasetRequestSchema = z.object({
  name: z.string().trim().min(1).max(120),
});
export type CreateDatasetRequest = z.infer<typeof createDatasetRequestSchema>;

export const updateDatasetRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    archive: z.literal(true).optional(),
  })
  .refine((value) => value.name !== undefined || value.archive === true, {
    message: "Provide a name, archive: true, or both",
  });
export type UpdateDatasetRequest = z.infer<typeof updateDatasetRequestSchema>;

export const rejectedSampleSchema = z
  .object({
    row: z.number().int().positive(),
    reason: z.string(),
  })
  .strict();
export type RejectedSample = z.infer<typeof rejectedSampleSchema>;

export const importRunSchema = z
  .object({
    id: z.string().uuid(),
    fileType: importFileTypeSchema,
    status: importRunStatusSchema,
    accepted: z.number().int().nonnegative(),
    rejected: z.number().int().nonnegative(),
    rejectedSamples: z.array(rejectedSampleSchema),
    error: z.string().nullable(),
    startedAt: z.string().datetime(),
    finishedAt: z.string().datetime().nullable(),
  })
  .strict();
export type ImportRunResponse = z.infer<typeof importRunSchema>;

export const productSampleSchema = z
  .object({
    externalId: z.string(),
    name: z.string(),
    category: z.string(),
    unitPrice: z.string(),
    unitCost: z.string(),
  })
  .strict();

export const storeSampleSchema = z
  .object({
    externalId: z.string(),
    name: z.string(),
  })
  .strict();

export const salesLineSampleSchema = z
  .object({
    businessDate: isoDateSchema,
    storeExternalId: z.string(),
    productExternalId: z.string(),
    quantity: z.string(),
    netAmount: z.string(),
    grossAmount: z.string(),
    checkRef: z.string(),
  })
  .strict();

export const datasetDetailSchema = datasetSummarySchema
  .extend({
    imports: z.array(importRunSchema),
    sample: z
      .object({
        products: z.array(productSampleSchema),
        stores: z.array(storeSampleSchema),
        salesLines: z.array(salesLineSampleSchema),
      })
      .strict(),
  })
  .strict();
export type DatasetDetail = z.infer<typeof datasetDetailSchema>;

export const activeDatasetResponseSchema = z
  .object({
    dataset: datasetSummarySchema.nullable(),
  })
  .strict();
export type ActiveDatasetResponse = z.infer<typeof activeDatasetResponseSchema>;

export const importSummarySchema = z
  .object({
    importRun: importRunSchema,
    dataset: datasetSummarySchema,
  })
  .strict();
export type ImportSummary = z.infer<typeof importSummarySchema>;

export const importQuerySchema = z.object({
  fileType: importFileTypeSchema,
});
export type ImportQuery = z.infer<typeof importQuerySchema>;
