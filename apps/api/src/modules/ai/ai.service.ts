import { Injectable } from "@nestjs/common";
import { APICallError, generateText, stepCountIs, streamText, type LanguageModel } from "ai";
import type { ChatStreamEvent, FinishReason } from "@opsinsight/shared";

import { AppException } from "../../common/errors/app.exception";
import { AppConfigService } from "../../config/config.service";
import { AuditService } from "../audit/audit.service";
import { AiToolAdapter, type RecordedToolCall } from "./ai-tool.adapter";
import { BudgetGuard } from "./budget-guard";
import { estimateCostUsd } from "./cost";
import { createLanguageModel } from "./llm.provider";
import { PromptBuilder } from "./prompt-builder";

export type HistoryMessage = {
  role: "USER" | "ASSISTANT";
  content: string;
};

export type StreamAnswerInput = {
  threadId: string;
  messageId: string;
  history: HistoryMessage[];
  userMessage: string;
  ctx: {
    userId: string;
    datasetId: string;
    correlationId: string;
  };
  abortSignal?: AbortSignal;
  /** Test seam: inject a mock language model. */
  model?: LanguageModel;
};

export type GenerateTextInput = {
  system: string;
  prompt: string;
  ctx: {
    userId: string;
    correlationId: string;
    messageId?: string;
    reportId?: string;
  };
  /** Overrides AI_MAX_OUTPUT_TOKENS when set (reports use REPORTS_NARRATIVE_MAX_TOKENS). */
  maxOutputTokens?: number;
  abortSignal?: AbortSignal;
  model?: LanguageModel;
};

/**
 * LLM entry points. streamAnswer powers chat; generateText is the non-streaming hook for P6.
 */
@Injectable()
export class AiService {
  constructor(
    private readonly config: AppConfigService,
    private readonly prompts: PromptBuilder,
    private readonly tools: AiToolAdapter,
    private readonly budget: BudgetGuard,
    private readonly audit: AuditService,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.config.get("AI_API_KEY"));
  }

  async *streamAnswer(input: StreamAnswerInput): AsyncGenerator<ChatStreamEvent> {
    if (!this.isConfigured() && !input.model) {
      throw AppException.aiNotConfigured();
    }

    const started = Date.now();
    const modelName = this.config.get("AI_MODEL");
    const maxToolCalls = this.budget.maxToolCalls();
    const recorded: RecordedToolCall[] = [];
    let promptTokens = 0;
    let completionTokens = 0;
    const emittedCallIds = new Set<string>();

    yield {
      event: "message_start",
      messageId: input.messageId,
      threadId: input.threadId,
    };

    const timeout = AbortSignal.timeout(this.budget.requestTimeoutMs());
    const abortSignal = input.abortSignal ? AbortSignal.any([input.abortSignal, timeout]) : timeout;

    try {
      const system = await this.prompts.buildSystemPrompt({
        datasetId: input.ctx.datasetId,
        userId: input.ctx.userId,
        correlationId: input.ctx.correlationId,
      });

      const sdkTools = this.tools.build(
        {
          userId: input.ctx.userId,
          datasetId: input.ctx.datasetId,
          correlationId: input.ctx.correlationId,
          messageId: input.messageId,
          maxToolCalls,
        },
        recorded,
      );

      const model = input.model ?? createLanguageModel(this.config);
      const result = streamText({
        model,
        system,
        messages: [
          ...input.history.map((message) => ({
            role: message.role === "USER" ? ("user" as const) : ("assistant" as const),
            content: message.content,
          })),
          { role: "user" as const, content: input.userMessage },
        ],
        tools: sdkTools,
        stopWhen: stepCountIs(maxToolCalls + 1),
        maxOutputTokens: this.budget.maxOutputTokens(),
        abortSignal,
      });

      for await (const part of result.fullStream) {
        for (const entry of recorded) {
          if (emittedCallIds.has(entry.callId)) continue;
          emittedCallIds.add(entry.callId);
          yield {
            event: "tool_call",
            callId: entry.callId,
            toolName: entry.toolName,
            args: entry.args,
          };
          yield {
            event: "tool_result",
            callId: entry.callId,
            toolName: entry.toolName,
            status: entry.status,
            result: entry.result,
            error: entry.error,
          };
          if (entry.chart) {
            yield {
              event: "chart",
              callId: entry.callId,
              spec: entry.chart,
            };
          }
        }

        if (part.type === "text-delta") {
          const delta = "text" in part ? String(part.text ?? "") : "";
          if (delta) {
            yield { event: "text_delta", delta };
          }
        }
      }

      const usage = await result.totalUsage;
      promptTokens = Number(usage.inputTokens ?? 0);
      completionTokens = Number(usage.outputTokens ?? 0);
      const sdkFinish = await result.finishReason;
      const finishReason = resolveFinishReason(recorded.length, maxToolCalls, sdkFinish);

      const computedCalls = recorded.map((entry) => ({
        callId: entry.callId,
        toolName: entry.toolName,
        args: entry.args,
        rowCount: entry.rowCount,
        durationMs: entry.durationMs,
        status: entry.status,
      }));
      yield { event: "computed_by", calls: computedCalls };

      await this.writeLlmAudit({
        userId: input.ctx.userId,
        messageId: input.messageId,
        model: modelName,
        promptTokens,
        completionTokens,
        durationMs: Date.now() - started,
        status: "OK",
        correlationId: input.ctx.correlationId,
      });

      yield {
        event: "message_end",
        messageId: input.messageId,
        usage: { promptTokens, completionTokens, model: modelName },
        finishReason,
      };
    } catch (error) {
      const mapped = mapProviderError(error, abortSignal);
      yield { event: "error", code: mapped.code, message: mapped.message };

      const computedCalls = recorded.map((entry) => ({
        callId: entry.callId,
        toolName: entry.toolName,
        args: entry.args,
        rowCount: entry.rowCount,
        durationMs: entry.durationMs,
        status: entry.status,
      }));
      if (computedCalls.length > 0) {
        yield { event: "computed_by", calls: computedCalls };
      }

      await this.writeLlmAudit({
        userId: input.ctx.userId,
        messageId: input.messageId,
        model: modelName,
        promptTokens,
        completionTokens,
        durationMs: Date.now() - started,
        status: "ERROR",
        correlationId: input.ctx.correlationId,
      });

      yield {
        event: "message_end",
        messageId: input.messageId,
        usage: { promptTokens, completionTokens, model: modelName },
        finishReason: "error",
      };
    }
  }

  async generateText(input: GenerateTextInput): Promise<{ text: string }> {
    if (!this.isConfigured() && !input.model) {
      throw AppException.aiNotConfigured();
    }
    const started = Date.now();
    const modelName = this.config.get("AI_MODEL");
    try {
      const model = input.model ?? createLanguageModel(this.config);
      const result = await generateText({
        model,
        system: input.system,
        prompt: input.prompt,
        maxOutputTokens: input.maxOutputTokens ?? this.budget.maxOutputTokens(),
        abortSignal: input.abortSignal ?? AbortSignal.timeout(this.budget.requestTimeoutMs()),
      });
      await this.writeLlmAudit({
        userId: input.ctx.userId,
        messageId: input.ctx.messageId,
        reportId: input.ctx.reportId,
        model: modelName,
        promptTokens: Number(result.usage.inputTokens ?? 0),
        completionTokens: Number(result.usage.outputTokens ?? 0),
        durationMs: Date.now() - started,
        status: "OK",
        correlationId: input.ctx.correlationId,
      });
      return { text: result.text };
    } catch (error) {
      await this.writeLlmAudit({
        userId: input.ctx.userId,
        messageId: input.ctx.messageId,
        reportId: input.ctx.reportId,
        model: modelName,
        promptTokens: 0,
        completionTokens: 0,
        durationMs: Date.now() - started,
        status: "ERROR",
        correlationId: input.ctx.correlationId,
      });
      throw error;
    }
  }

  private async writeLlmAudit(input: {
    userId: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    durationMs: number;
    status: "OK" | "ERROR";
    correlationId: string;
    messageId?: string | null;
    reportId?: string | null;
  }): Promise<void> {
    const costEstimate = estimateCostUsd(
      input.promptTokens,
      input.completionTokens,
      this.config.get("AI_INPUT_COST_PER_MTOK"),
      this.config.get("AI_OUTPUT_COST_PER_MTOK"),
    );
    await this.audit.recordLlmCall({
      ...input,
      costEstimate,
    });
  }
}

export function mapProviderError(
  error: unknown,
  abortSignal?: AbortSignal,
): { code: string; message: string } {
  if (abortSignal?.aborted || (error instanceof Error && error.name === "AbortError")) {
    return { code: "AI_TIMEOUT", message: "The AI request timed out or was cancelled." };
  }
  if (error instanceof APICallError) {
    return { code: "AI_PROVIDER_ERROR", message: "The AI provider returned an error." };
  }
  if (error instanceof AppException && error.code === "AI_NOT_CONFIGURED") {
    return { code: error.code, message: error.message };
  }
  return { code: "AI_PROVIDER_ERROR", message: "The AI provider returned an error." };
}

function resolveFinishReason(
  toolCallCount: number,
  maxToolCalls: number,
  sdkFinish: string,
): FinishReason {
  if (toolCallCount >= maxToolCalls && sdkFinish !== "stop") return "tool_limit";
  if (toolCallCount === 0) return "refused";
  if (sdkFinish === "length") return "length";
  if (toolCallCount >= maxToolCalls) return "tool_limit";
  return "stop";
}
