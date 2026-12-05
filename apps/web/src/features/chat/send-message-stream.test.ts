import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAccessToken } from "@/lib/api";

import { sendMessageStream } from "./api";

function sseBody(frames: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i >= frames.length) {
        controller.close();
        return;
      }
      controller.enqueue(encoder.encode(frames[i]));
      i += 1;
    },
  });
}

describe("sendMessageStream", () => {
  beforeEach(() => {
    setAccessToken("tok");
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setAccessToken(null);
  });

  it("parses validated events and ignores invalid JSON payloads", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(
      new Response(
        sseBody([
          'event: text_delta\ndata: {"event":"text_delta","delta":"Hi"}\n\n',
          "event: text_delta\ndata: not-json\n\n",
          'event: message_end\ndata: {"event":"message_end","messageId":"11111111-1111-4111-8111-111111111111","usage":{"promptTokens":1,"completionTokens":1,"model":"m"},"finishReason":"stop"}\n\n',
        ]),
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        },
      ),
    );

    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const onEvent = vi.fn();

    await sendMessageStream("22222222-2222-2222-2222-222222222222", "hello", { onEvent });

    expect(onEvent.mock.calls.map((c) => c[0].event)).toEqual(["text_delta", "message_end"]);
    warn.mockRestore();
  });

  it("throws ApiError for pre-stream HTTP failures", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "AI_DAILY_CAP_EXCEEDED",
            message: "Daily cap",
            details: { resetAt: "2024-01-02T00:00:00.000Z" },
            correlationId: "c1",
          },
        }),
        { status: 429, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      sendMessageStream("22222222-2222-2222-2222-222222222222", "hello", { onEvent: vi.fn() }),
    ).rejects.toMatchObject({ code: "AI_DAILY_CAP_EXCEEDED", status: 429 });
  });
});
