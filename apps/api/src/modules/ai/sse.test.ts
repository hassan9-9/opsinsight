import { describe, expect, it } from "vitest";

import { encodeSse } from "./sse";

describe("encodeSse", () => {
  it("emits event and data frames", () => {
    const frame = encodeSse({
      event: "text_delta",
      delta: "Hello",
    });
    expect(frame).toBe('event: text_delta\ndata: {"event":"text_delta","delta":"Hello"}\n\n');
  });

  it("encodes message_end", () => {
    const frame = encodeSse({
      event: "message_end",
      messageId: "00000000-0000-4000-8000-000000000099",
      usage: { promptTokens: 1, completionTokens: 2, model: "gpt-4o-mini" },
      finishReason: "stop",
    });
    expect(frame.startsWith("event: message_end\n")).toBe(true);
    expect(frame.endsWith("\n\n")).toBe(true);
    expect(frame).toContain('"finishReason":"stop"');
  });
});
