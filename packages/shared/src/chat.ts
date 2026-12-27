import { z } from "zod";

import { toolResultSchema } from "./tools.js";

/** Chat and SSE contracts shared by the API and the web app. */

export const chartSpecSchema = z
  .object({
    type: z.enum(["bar", "line"]),
    title: z.string().min(1),
    xKey: z.string().min(1),
    yKeys: z.array(z.string().min(1)).min(1),
    unit: z.enum(["currency", "quantity", "count"]).optional(),
  })
  .strict();
export type ChartSpec = z.infer<typeof chartSpecSchema>;

export const toolCallPartSchema = z
  .object({
    type: z.literal("tool_call"),
    callId: z.string().min(1),
    toolName: z.string().min(1),
    args: z.record(z.string(), z.unknown()),
  })
  .strict();

export const toolResultPartSchema = z
  .object({
    type: z.literal("tool_result"),
    callId: z.string().min(1),
    toolName: z.string().min(1),
    status: z.enum(["OK", "INVALID_ARGS", "ERROR"]),
    result: toolResultSchema.optional(),
    error: z.string().optional(),
  })
  .strict();

export const chartPartSchema = z
  .object({
    type: z.literal("chart"),
    callId: z.string().min(1),
    spec: chartSpecSchema,
  })
  .strict();

export const computedByCallSchema = z
  .object({
    callId: z.string().min(1),
    toolName: z.string().min(1),
    args: z.record(z.string(), z.unknown()),
    rowCount: z.number().int().nonnegative(),
    durationMs: z.number().int().nonnegative(),
    status: z.enum(["OK", "INVALID_ARGS", "ERROR"]),
  })
  .strict();

export const computedByPartSchema = z
  .object({
    type: z.literal("computed_by"),
    calls: z.array(computedByCallSchema),
  })
  .strict();

export const textPartSchema = z
  .object({
    type: z.literal("text"),
    text: z.string(),
  })
  .strict();

export const messagePartSchema = z.discriminatedUnion("type", [
  textPartSchema,
  toolCallPartSchema,
  toolResultPartSchema,
  chartPartSchema,
  computedByPartSchema,
]);
export type MessagePart = z.infer<typeof messagePartSchema>;

export const chatThreadSchema = z
  .object({
    id: z.string().uuid(),
    datasetId: z.string().uuid(),
    datasetName: z.string().optional(),
    title: z.string(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime().optional(),
    lastMessageAt: z.string().datetime().nullable().optional(),
  })
  .strict();
export type ChatThread = z.infer<typeof chatThreadSchema>;

export const createThreadRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
  })
  .strict();
export type CreateThreadRequest = z.infer<typeof createThreadRequestSchema>;

export const renameThreadRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
  })
  .strict();
export type RenameThreadRequest = z.infer<typeof renameThreadRequestSchema>;

export const sendMessageRequestSchema = z
  .object({
    content: z.string().trim().min(1).max(4000),
  })
  .strict();
export type SendMessageRequest = z.infer<typeof sendMessageRequestSchema>;

export const chatMessageSchema = z
  .object({
    id: z.string().uuid(),
    threadId: z.string().uuid(),
    role: z.enum(["USER", "ASSISTANT"]),
    content: z.string(),
    parts: z.array(messagePartSchema),
    createdAt: z.string().datetime(),
  })
  .strict();
export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatThreadDetailSchema = chatThreadSchema
  .extend({
    messages: z.array(chatMessageSchema),
  })
  .strict();
export type ChatThreadDetail = z.infer<typeof chatThreadDetailSchema>;

export const finishReasonSchema = z.enum(["stop", "length", "tool_limit", "refused", "error"]);
export type FinishReason = z.infer<typeof finishReasonSchema>;

const streamBase = {
  message_start: z
    .object({
      event: z.literal("message_start"),
      messageId: z.string().uuid(),
      threadId: z.string().uuid(),
    })
    .strict(),
  text_delta: z
    .object({
      event: z.literal("text_delta"),
      delta: z.string(),
    })
    .strict(),
  tool_call: toolCallPartSchema
    .omit({ type: true })
    .extend({ event: z.literal("tool_call") })
    .strict(),
  tool_result: toolResultPartSchema
    .omit({ type: true })
    .extend({ event: z.literal("tool_result") })
    .strict(),
  chart: chartPartSchema
    .omit({ type: true })
    .extend({ event: z.literal("chart") })
    .strict(),
  computed_by: computedByPartSchema
    .omit({ type: true })
    .extend({ event: z.literal("computed_by") })
    .strict(),
  message_end: z
    .object({
      event: z.literal("message_end"),
      messageId: z.string().uuid(),
      usage: z
        .object({
          promptTokens: z.number().int().nonnegative(),
          completionTokens: z.number().int().nonnegative(),
          model: z.string().min(1),
        })
        .strict(),
      finishReason: finishReasonSchema,
    })
    .strict(),
  error: z
    .object({
      event: z.literal("error"),
      code: z.string().min(1),
      message: z.string().min(1),
    })
    .strict(),
};

export const chatStreamEventSchema = z.discriminatedUnion("event", [
  streamBase.message_start,
  streamBase.text_delta,
  streamBase.tool_call,
  streamBase.tool_result,
  streamBase.chart,
  streamBase.computed_by,
  streamBase.message_end,
  streamBase.error,
]);
export type ChatStreamEvent = z.infer<typeof chatStreamEventSchema>;
