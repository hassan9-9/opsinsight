import type { ChatStreamEvent } from "@opsinsight/shared";
import { describe, expect, it } from "vitest";

import { partsForRender, reduceStreamEvents } from "./reduce-stream";

const recorded: ChatStreamEvent[] = [
  {
    event: "message_start",
    messageId: "11111111-1111-4111-8111-111111111111",
    threadId: "22222222-2222-4222-8222-222222222222",
  },
  {
    event: "tool_call",
    callId: "call_1",
    toolName: "topSellers",
    args: { period: "last_month", metric: "netRevenue", limit: 10 },
  },
  {
    event: "tool_result",
    callId: "call_1",
    toolName: "topSellers",
    status: "OK",
    result: {
      columns: [{ key: "productName", label: "Product", type: "string" }],
      rows: [{ productName: "Burger" }],
      meta: {
        period: { from: "2024-01-01", to: "2024-01-31" },
        storeScope: "all",
        rowCount: 1,
        truncated: false,
        durationMs: 12,
      },
    },
  },
  {
    event: "chart",
    callId: "call_1",
    spec: {
      type: "bar",
      title: "Top sellers",
      xKey: "productName",
      yKeys: ["netRevenue"],
      unit: "currency",
    },
  },
  { event: "text_delta", delta: "Top " },
  { event: "text_delta", delta: "sellers." },
  {
    event: "computed_by",
    calls: [
      {
        callId: "call_1",
        toolName: "topSellers",
        args: { period: "last_month" },
        rowCount: 1,
        durationMs: 12,
        status: "OK",
      },
    ],
  },
  {
    event: "message_end",
    messageId: "11111111-1111-4111-8111-111111111111",
    usage: { promptTokens: 10, completionTokens: 5, model: "test" },
    finishReason: "stop",
  },
];

describe("reduceStreamEvents", () => {
  it("folds a recorded sequence into MessagePart[] matching persistence shape", () => {
    const state = reduceStreamEvents(recorded);

    expect(state.messageId).toBe("11111111-1111-4111-8111-111111111111");
    expect(state.finishReason).toBe("stop");
    expect(state.text).toBe("Top sellers.");
    expect(state.parts.map((p) => p.type)).toEqual([
      "tool_call",
      "tool_result",
      "chart",
      "computed_by",
    ]);

    expect(partsForRender(state).map((p) => p.type)).toEqual([
      "tool_call",
      "tool_result",
      "chart",
      "computed_by",
      "text",
    ]);
  });

  it("records stream errors", () => {
    const state = reduceStreamEvents([
      {
        event: "error",
        code: "AI_PROVIDER_ERROR",
        message: "upstream",
      },
    ]);
    expect(state.error).toEqual({ code: "AI_PROVIDER_ERROR", message: "upstream" });
    expect(state.finishReason).toBe("error");
  });
});
