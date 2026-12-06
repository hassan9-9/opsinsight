import { z } from "zod";

import { isoDateSchema } from "./datasets.js";

/** Audit read contracts shared by the API and the Activity web filters. */

export const toolCallAuditStatusSchema = z.enum(["OK", "INVALID_ARGS", "ERROR"]);
export type ToolCallAuditStatus = z.infer<typeof toolCallAuditStatusSchema>;

export const llmCallAuditStatusSchema = z.enum(["OK", "ERROR"]);
export type LlmCallAuditStatus = z.infer<typeof llmCallAuditStatusSchema>;

/** Derived from messageId / reportId presence on ToolCallAudit. */
export const auditSourceSchema = z.enum(["chat", "report", "debug"]);
export type AuditSource = z.infer<typeof auditSourceSchema>;

export const paginatedMetaSchema = z
  .object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    total: z.number().int().nonnegative(),
  })
  .strict();
export type PaginatedMeta = z.infer<typeof paginatedMetaSchema>;

const optionalUuid = z.string().uuid().optional();
const optionalIsoDate = isoDateSchema.optional();

export const toolCallAuditQuerySchema = z
  .object({
    userId: optionalUuid,
    datasetId: optionalUuid,
    toolName: z.string().min(1).optional(),
    status: toolCallAuditStatusSchema.optional(),
    source: auditSourceSchema.optional(),
    from: optionalIsoDate,
    to: optionalIsoDate,
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(100).default(25),
  })
  .strict();
export type ToolCallAuditQuery = z.infer<typeof toolCallAuditQuerySchema>;

export const llmCallAuditQuerySchema = z
  .object({
    userId: optionalUuid,
    status: llmCallAuditStatusSchema.optional(),
    model: z.string().min(1).optional(),
    from: optionalIsoDate,
    to: optionalIsoDate,
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(100).default(25),
  })
  .strict();
export type LlmCallAuditQuery = z.infer<typeof llmCallAuditQuerySchema>;

export const usageDailyQuerySchema = z
  .object({
    from: optionalIsoDate,
    to: optionalIsoDate,
  })
  .strict();
export type UsageDailyQuery = z.infer<typeof usageDailyQuerySchema>;

const auditUserRefSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
  })
  .strict();

const auditDatasetRefSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
  })
  .strict();

export const toolCallAuditRowSchema = z
  .object({
    id: z.string().uuid(),
    createdAt: z.string().datetime(),
    user: auditUserRefSchema,
    dataset: auditDatasetRefSchema,
    toolName: z.string(),
    args: z.unknown(),
    rowCount: z.number().int().nonnegative(),
    durationMs: z.number().int().nonnegative(),
    status: toolCallAuditStatusSchema,
    error: z.string().nullable(),
    correlationId: z.string(),
    messageId: z.string().uuid().nullable(),
    reportId: z.string().uuid().nullable(),
    threadId: z.string().uuid().nullable(),
    source: auditSourceSchema,
  })
  .strict();
export type ToolCallAuditRow = z.infer<typeof toolCallAuditRowSchema>;

export const llmCallAuditRowSchema = z
  .object({
    id: z.string().uuid(),
    createdAt: z.string().datetime(),
    user: auditUserRefSchema,
    model: z.string(),
    promptTokens: z.number().int().nonnegative(),
    completionTokens: z.number().int().nonnegative(),
    durationMs: z.number().int().nonnegative(),
    costEstimate: z.number(),
    status: llmCallAuditStatusSchema,
    correlationId: z.string(),
    messageId: z.string().uuid().nullable(),
    reportId: z.string().uuid().nullable(),
    threadId: z.string().uuid().nullable(),
  })
  .strict();
export type LlmCallAuditRow = z.infer<typeof llmCallAuditRowSchema>;

export const usageDailyRowSchema = z
  .object({
    day: isoDateSchema,
    requests: z.number().int().nonnegative(),
    promptTokens: z.number().int().nonnegative(),
    completionTokens: z.number().int().nonnegative(),
    costEstimate: z.number(),
    toolCalls: z.number().int().nonnegative(),
    errors: z.number().int().nonnegative(),
  })
  .strict();
export type UsageDailyRow = z.infer<typeof usageDailyRowSchema>;

export const auditFiltersResponseSchema = z
  .object({
    toolNames: z.array(z.string()),
    models: z.array(z.string()),
    users: z.array(auditUserRefSchema),
    datasets: z.array(auditDatasetRefSchema),
  })
  .strict();
export type AuditFiltersResponse = z.infer<typeof auditFiltersResponseSchema>;

export const suggestedWeekResponseSchema = z
  .object({
    weekStart: isoDateSchema,
    datasetId: z.string().uuid(),
    datasetName: z.string(),
    dateTo: isoDateSchema,
  })
  .strict();
export type SuggestedWeekResponse = z.infer<typeof suggestedWeekResponseSchema>;
