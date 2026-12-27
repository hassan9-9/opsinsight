import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../prisma/prisma.service";

export type ToolCallAuditInput = {
  userId: string;
  datasetId: string;
  toolName: string;
  args: unknown;
  rowCount: number;
  durationMs: number;
  status: "OK" | "INVALID_ARGS" | "ERROR";
  error?: string | null;
  correlationId: string;
  messageId?: string | null;
  reportId?: string | null;
};

export type LlmCallAuditInput = {
  userId: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  durationMs: number;
  costEstimate: number;
  status: "OK" | "ERROR";
  correlationId: string;
  messageId?: string | null;
  reportId?: string | null;
};

/**
 * Writes tool-call and LLM-call audit rows. Callers never write these tables through Prisma
 * directly.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async recordToolCall(input: ToolCallAuditInput): Promise<void> {
    await this.prisma.toolCallAudit.create({
      data: {
        userId: input.userId,
        datasetId: input.datasetId,
        toolName: input.toolName,
        args: input.args as object,
        rowCount: input.rowCount,
        durationMs: input.durationMs,
        status: input.status,
        error: input.error ?? null,
        correlationId: input.correlationId,
        messageId: input.messageId ?? null,
        reportId: input.reportId ?? null,
      },
    });
  }

  async recordLlmCall(input: LlmCallAuditInput): Promise<void> {
    await this.prisma.llmCallAudit.create({
      data: {
        userId: input.userId,
        model: input.model,
        promptTokens: input.promptTokens,
        completionTokens: input.completionTokens,
        durationMs: input.durationMs,
        costEstimate: input.costEstimate,
        status: input.status,
        correlationId: input.correlationId,
        messageId: input.messageId ?? null,
        reportId: input.reportId ?? null,
      },
    });
  }
}
