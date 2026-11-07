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

/**
 * Writes tool-call audit rows. LlmCallAudit arrives in P5. Callers never write ToolCallAudit
 * through Prisma directly.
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
}
