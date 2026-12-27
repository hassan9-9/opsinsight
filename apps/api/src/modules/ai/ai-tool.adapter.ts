import { Injectable } from "@nestjs/common";
import { tool, type ToolSet } from "ai";
import type { ToolResult } from "@opsinsight/shared";

import { AppException } from "../../common/errors/app.exception";
import { ToolRegistry } from "../tools/tool.registry";
import { ToolsService } from "../tools/tools.service";
import { ChartMapper } from "./chart-mapper";

export type AiToolContext = {
  userId: string;
  datasetId: string;
  correlationId: string;
  messageId: string;
  maxToolCalls: number;
};

export type RecordedToolCall = {
  callId: string;
  toolName: string;
  args: Record<string, unknown>;
  status: "OK" | "INVALID_ARGS" | "ERROR";
  result?: ToolResult;
  error?: string;
  rowCount: number;
  durationMs: number;
  chart: ReturnType<ChartMapper["map"]>;
};

/**
 * Builds the Vercel AI SDK tool map from ToolRegistry. Execution always goes through
 * ToolsService so datasetId stays server-side and ToolCallAudit is written.
 */
@Injectable()
export class AiToolAdapter {
  constructor(
    private readonly registry: ToolRegistry,
    private readonly tools: ToolsService,
    private readonly charts: ChartMapper,
  ) {}

  /**
   * Creates SDK tools bound to a single streamAnswer context. recorded accumulates every
   * attempt (including INVALID_ARGS / ERROR) for SSE and ASSISTANT parts.
   */
  build(ctx: AiToolContext, recorded: RecordedToolCall[]): ToolSet {
    const tools: ToolSet = {};
    for (const analytical of this.registry.list()) {
      const name = analytical.name;
      tools[name] = tool({
        description: analytical.description,
        inputSchema: analytical.argsSchema,
        execute: async (rawArgs, options) => {
          const callId = options.toolCallId;
          const args =
            rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs)
              ? (rawArgs as Record<string, unknown>)
              : {};

          if (recorded.length >= ctx.maxToolCalls) {
            const entry: RecordedToolCall = {
              callId,
              toolName: name,
              args,
              status: "ERROR",
              error: "Tool call limit reached for this question",
              rowCount: 0,
              durationMs: 0,
              chart: null,
            };
            recorded.push(entry);
            throw new Error(entry.error);
          }

          try {
            const result = await this.tools.execute({
              name,
              rawArgs: args,
              userId: ctx.userId,
              datasetId: ctx.datasetId,
              correlationId: ctx.correlationId,
              source: "chat",
              messageId: ctx.messageId,
            });
            const entry: RecordedToolCall = {
              callId,
              toolName: name,
              args,
              status: "OK",
              result,
              rowCount: result.meta.rowCount,
              durationMs: result.meta.durationMs,
              chart: this.charts.map(name, args),
            };
            recorded.push(entry);
            return result;
          } catch (error) {
            const isValidation = error instanceof AppException && error.code === "VALIDATION_ERROR";
            const message =
              error instanceof AppException
                ? error.message
                : error instanceof Error
                  ? error.message
                  : "Tool execution failed";
            const entry: RecordedToolCall = {
              callId,
              toolName: name,
              args,
              status: isValidation ? "INVALID_ARGS" : "ERROR",
              error: message,
              rowCount: 0,
              durationMs: 0,
              chart: null,
            };
            recorded.push(entry);
            // Returning a thrown error becomes a tool-error part the model can correct once.
            throw new Error(message, { cause: error });
          }
        },
      });
    }
    return tools;
  }
}
