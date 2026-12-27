import { HttpStatus, Injectable } from "@nestjs/common";
import type { ToolResult, ToolSource } from "@opsinsight/shared";

import { AppException } from "../../common/errors/app.exception";
import { formatDbDate } from "../../common/dates";
import { AppConfigService } from "../../config/config.service";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { PeriodResolutionError } from "./period";
import { ToolRegistry } from "./tool.registry";
import type { ToolContext } from "./tool.types";

export type ExecuteToolInput = {
  name: string;
  rawArgs: unknown;
  userId: string;
  datasetId: string;
  correlationId: string;
  source: ToolSource;
  messageId?: string;
  reportId?: string;
};

/**
 * Validates arguments, runs an allowlisted tool, and writes a ToolCallAudit row for every
 * outcome: INVALID_ARGS, OK, or ERROR.
 */
@Injectable()
export class ToolsService {
  constructor(
    private readonly registry: ToolRegistry,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async execute(input: ExecuteToolInput): Promise<ToolResult> {
    const tool = this.registry.get(input.name);
    if (!tool) {
      throw AppException.notFound("Tool", input.name);
    }

    const dataset = await this.prisma.dataset.findFirst({
      where: { id: input.datasetId, deletedAt: null },
      select: { id: true, status: true, dateFrom: true, dateTo: true },
    });
    if (!dataset) throw AppException.notFound("Dataset", input.datasetId);
    if (dataset.status !== "READY") {
      throw AppException.conflict("Only a READY dataset can be queried");
    }

    const ctx: ToolContext = {
      datasetId: dataset.id,
      userId: input.userId,
      correlationId: input.correlationId,
      source: input.source,
      messageId: input.messageId,
      reportId: input.reportId,
      dateFrom: dataset.dateFrom ? formatDbDate(dataset.dateFrom) : null,
      dateTo: dataset.dateTo ? formatDbDate(dataset.dateTo) : null,
      rowLimitDefault: this.config.get("TOOL_ROW_LIMIT_DEFAULT"),
      rowLimitMax: this.config.get("TOOL_ROW_LIMIT_MAX"),
    };

    const parsed = tool.argsSchema.safeParse(input.rawArgs ?? {});
    if (!parsed.success) {
      await this.audit.recordToolCall({
        userId: input.userId,
        datasetId: input.datasetId,
        toolName: tool.name,
        args: input.rawArgs ?? {},
        rowCount: 0,
        durationMs: 0,
        status: "INVALID_ARGS",
        error: "Invalid tool arguments",
        correlationId: input.correlationId,
        messageId: input.messageId,
        reportId: input.reportId,
      });
      throw AppException.validation("Invalid tool arguments", parsed.error.issues);
    }

    const started = Date.now();
    try {
      const result = await tool.execute(parsed.data, ctx);
      await this.audit.recordToolCall({
        userId: input.userId,
        datasetId: input.datasetId,
        toolName: tool.name,
        args: parsed.data,
        rowCount: result.meta.rowCount,
        durationMs: result.meta.durationMs,
        status: "OK",
        correlationId: input.correlationId,
        messageId: input.messageId,
        reportId: input.reportId,
      });
      return result;
    } catch (error) {
      const durationMs = Date.now() - started;
      const sanitized = sanitizeToolError(error);
      await this.audit.recordToolCall({
        userId: input.userId,
        datasetId: input.datasetId,
        toolName: tool.name,
        args: parsed.data,
        rowCount: 0,
        durationMs,
        status: "ERROR",
        error: sanitized,
        correlationId: input.correlationId,
        messageId: input.messageId,
        reportId: input.reportId,
      });
      if (error instanceof AppException) throw error;
      if (error instanceof PeriodResolutionError) {
        throw AppException.validation(error.message);
      }
      throw new AppException(
        "TOOL_ERROR",
        "Tool execution failed",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}

export function sanitizeToolError(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.replace(/\s+/g, " ").trim();
    return message.slice(0, 240) || "Tool execution failed";
  }
  return "Tool execution failed";
}
