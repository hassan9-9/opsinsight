import { tool } from "ai";
import { convertArrayToReadableStream, MockLanguageModelV3 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { ChatStreamEvent } from "@opsinsight/shared";

import { AppException } from "../../common/errors/app.exception";
import { AiService } from "./ai.service";

async function collect(gen: AsyncGenerator<ChatStreamEvent>): Promise<ChatStreamEvent[]> {
  const events: ChatStreamEvent[] = [];
  for await (const event of gen) events.push(event);
  return events;
}

function mockModel(
  doStream: () => Promise<{ stream: ReadableStream<unknown> }>,
): MockLanguageModelV3 {
  return new MockLanguageModelV3({ doStream: doStream as never });
}

function textFinish(delta: string) {
  return convertArrayToReadableStream([
    { type: "text-start", id: "t1" },
    { type: "text-delta", id: "t1", delta },
    { type: "text-end", id: "t1" },
    {
      type: "finish",
      finishReason: { unified: "stop", raw: undefined },
      usage: { inputTokens: 5, outputTokens: 3, totalTokens: 8 },
    },
  ] as never);
}

function toolCallFinish(id: string, args: Record<string, unknown>) {
  return convertArrayToReadableStream([
    { type: "tool-input-start", id, toolName: "topSellers" },
    { type: "tool-input-delta", id, delta: JSON.stringify(args) },
    { type: "tool-input-end", id },
    {
      type: "tool-call",
      toolCallId: id,
      toolName: "topSellers",
      input: JSON.stringify(args),
    },
    {
      type: "finish",
      finishReason: { unified: "tool-calls", raw: undefined },
      usage: { inputTokens: 10, outputTokens: 4, totalTokens: 14 },
    },
  ] as never);
}

describe("AiService.streamAnswer", () => {
  const audit = { recordLlmCall: vi.fn().mockResolvedValue(undefined) };
  const prompts = {
    buildSystemPrompt: vi.fn().mockResolvedValue("system rules and dataset scope"),
  };
  const budget = {
    maxToolCalls: () => 2,
    maxOutputTokens: () => 200,
    requestTimeoutMs: () => 5_000,
  };
  const config = {
    get: vi.fn((key: string) => {
      const values: Record<string, unknown> = {
        AI_MODEL: "mock-model",
        AI_API_KEY: "test-key",
        AI_INPUT_COST_PER_MTOK: 0,
        AI_OUTPUT_COST_PER_MTOK: 0,
      };
      return values[key];
    }),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("runs one tool call then streams text", async () => {
    let step = 0;
    const model = mockModel(async () => {
      step += 1;
      if (step === 1) return { stream: toolCallFinish("call_1", { period: "last_month" }) };
      return { stream: textFinish("Top sellers were burgers.") };
    });

    const toolsExecute = vi.fn().mockResolvedValue({
      columns: [{ key: "productName", label: "Product", type: "string" }],
      rows: [{ productName: "Burger" }],
      meta: {
        period: { from: "2025-11-01", to: "2025-11-30" },
        storeScope: "all",
        rowCount: 1,
        truncated: false,
        durationMs: 2,
      },
    });
    const toolAdapter = {
      build: (_ctx: unknown, recorded: unknown[]) => ({
        topSellers: tool({
          description: "rank",
          inputSchema: z.object({ period: z.string() }),
          execute: async (args: { period: string }, opts: { toolCallId: string }) => {
            const result = (await toolsExecute({
              name: "topSellers",
              rawArgs: args,
              datasetId: "ds",
            })) as {
              columns: unknown[];
              rows: unknown[];
              meta: Record<string, unknown>;
            };
            recorded.push({
              callId: opts.toolCallId,
              toolName: "topSellers",
              args,
              status: "OK",
              result,
              rowCount: 1,
              durationMs: 2,
              chart: {
                type: "bar",
                title: "Top sellers",
                xKey: "productName",
                yKeys: ["netRevenue"],
              },
            });
            return result;
          },
        }),
      }),
    };

    const service = new AiService(
      config as never,
      prompts as never,
      toolAdapter as never,
      budget as never,
      audit as never,
    );

    const events = await collect(
      service.streamAnswer({
        threadId: "00000000-0000-4000-8000-000000000010",
        messageId: "00000000-0000-4000-8000-000000000011",
        history: [],
        userMessage: "top sellers?",
        ctx: { userId: "u1", datasetId: "ds", correlationId: "c1" },
        model,
      }),
    );

    expect(events.map((e) => e.event)).toEqual(
      expect.arrayContaining([
        "message_start",
        "tool_call",
        "tool_result",
        "chart",
        "text_delta",
        "computed_by",
        "message_end",
      ]),
    );
    expect(toolsExecute).toHaveBeenCalledOnce();
    expect(audit.recordLlmCall).toHaveBeenCalledWith(
      expect.objectContaining({ status: "OK", model: "mock-model" }),
    );
  });

  it("corrects invalid args on a second tool call", async () => {
    let step = 0;
    const model = mockModel(async () => {
      step += 1;
      if (step === 1) return { stream: toolCallFinish("call_1", { period: "bad" }) };
      if (step === 2) return { stream: toolCallFinish("call_2", { period: "last_month" }) };
      return { stream: textFinish("Corrected.") };
    });

    const toolAdapter = {
      build: (_ctx: unknown, recorded: unknown[]) => ({
        topSellers: tool({
          description: "rank",
          inputSchema: z.object({ period: z.string() }),
          execute: async (args: { period: string }, opts: { toolCallId: string }) => {
            if (args.period === "bad") {
              recorded.push({
                callId: opts.toolCallId,
                toolName: "topSellers",
                args,
                status: "INVALID_ARGS",
                error: "Invalid tool arguments",
                rowCount: 0,
                durationMs: 0,
                chart: null,
              });
              throw new Error("Invalid tool arguments");
            }
            recorded.push({
              callId: opts.toolCallId,
              toolName: "topSellers",
              args,
              status: "OK",
              result: {
                columns: [],
                rows: [],
                meta: {
                  period: null,
                  storeScope: "all",
                  rowCount: 0,
                  truncated: false,
                  durationMs: 1,
                },
              },
              rowCount: 0,
              durationMs: 1,
              chart: null,
            });
            return { ok: true };
          },
        }),
      }),
    };

    const service = new AiService(
      config as never,
      prompts as never,
      toolAdapter as never,
      budget as never,
      audit as never,
    );
    const events = await collect(
      service.streamAnswer({
        threadId: "00000000-0000-4000-8000-000000000010",
        messageId: "00000000-0000-4000-8000-000000000012",
        history: [],
        userMessage: "top?",
        ctx: { userId: "u1", datasetId: "ds", correlationId: "c1" },
        model,
      }),
    );
    const results = events.filter((e) => e.event === "tool_result");
    expect(results.map((e) => (e.event === "tool_result" ? e.status : ""))).toEqual([
      "INVALID_ARGS",
      "OK",
    ]);
  });

  it("finishes with tool_limit when max tool calls are used", async () => {
    let step = 0;
    const model = mockModel(async () => {
      step += 1;
      if (step <= 2) return { stream: toolCallFinish(`call_${step}`, { period: "last_month" }) };
      return { stream: textFinish("Stopped.") };
    });

    const toolAdapter = {
      build: (ctx: { maxToolCalls: number }, recorded: unknown[]) => ({
        topSellers: tool({
          description: "rank",
          inputSchema: z.object({ period: z.string() }),
          execute: async (args: { period: string }, opts: { toolCallId: string }) => {
            if (recorded.length >= ctx.maxToolCalls) {
              recorded.push({
                callId: opts.toolCallId,
                toolName: "topSellers",
                args,
                status: "ERROR",
                error: "limit",
                rowCount: 0,
                durationMs: 0,
                chart: null,
              });
              throw new Error("limit");
            }
            recorded.push({
              callId: opts.toolCallId,
              toolName: "topSellers",
              args,
              status: "OK",
              rowCount: 0,
              durationMs: 1,
              chart: null,
            });
            return { ok: true };
          },
        }),
      }),
    };

    const service = new AiService(
      config as never,
      prompts as never,
      toolAdapter as never,
      { ...budget, maxToolCalls: () => 2 } as never,
      audit as never,
    );
    const events = await collect(
      service.streamAnswer({
        threadId: "00000000-0000-4000-8000-000000000010",
        messageId: "00000000-0000-4000-8000-000000000013",
        history: [],
        userMessage: "many tools",
        ctx: { userId: "u1", datasetId: "ds", correlationId: "c1" },
        model,
      }),
    );
    const end = events.find((e) => e.event === "message_end");
    expect(end && end.event === "message_end" ? end.finishReason : null).toBe("tool_limit");
  });

  it("marks refusal when zero tools are called", async () => {
    const model = mockModel(async () => ({
      stream: textFinish("I cannot forecast next month."),
    }));
    const service = new AiService(
      config as never,
      prompts as never,
      { build: () => ({}) } as never,
      budget as never,
      audit as never,
    );
    const events = await collect(
      service.streamAnswer({
        threadId: "00000000-0000-4000-8000-000000000010",
        messageId: "00000000-0000-4000-8000-000000000014",
        history: [],
        userMessage: "Predict next month's sales.",
        ctx: { userId: "u1", datasetId: "ds", correlationId: "c1" },
        model,
      }),
    );
    const end = events.find((e) => e.event === "message_end");
    expect(end && end.event === "message_end" ? end.finishReason : null).toBe("refused");
  });

  it("emits a provider error event and ERROR audit", async () => {
    const model = mockModel(async () => {
      throw new Error("upstream failed");
    });
    const service = new AiService(
      config as never,
      prompts as never,
      { build: () => ({}) } as never,
      budget as never,
      audit as never,
    );
    const events = await collect(
      service.streamAnswer({
        threadId: "00000000-0000-4000-8000-000000000010",
        messageId: "00000000-0000-4000-8000-000000000015",
        history: [],
        userMessage: "hi",
        ctx: { userId: "u1", datasetId: "ds", correlationId: "c1" },
        model,
      }),
    );
    expect(events.some((e) => e.event === "error")).toBe(true);
    expect(audit.recordLlmCall).toHaveBeenCalledWith(expect.objectContaining({ status: "ERROR" }));
  });

  it("throws AI_NOT_CONFIGURED when no key and no injected model", async () => {
    const service = new AiService(
      { get: () => undefined } as never,
      prompts as never,
      { build: () => ({}) } as never,
      budget as never,
      audit as never,
    );
    const gen = service.streamAnswer({
      threadId: "00000000-0000-4000-8000-000000000010",
      messageId: "00000000-0000-4000-8000-000000000016",
      history: [],
      userMessage: "hi",
      ctx: { userId: "u1", datasetId: "ds", correlationId: "c1" },
    });
    await expect(gen.next()).rejects.toBeInstanceOf(AppException);
  });
});
