import { describe, expect, it } from "vitest";

import { createSseParser, parseSseText } from "./sse";

describe("sse parser", () => {
  it("parses a complete event with LF", () => {
    const frames = parseSseText('event: text_delta\ndata: {"event":"text_delta","delta":"Hi"}\n\n');
    expect(frames).toEqual([{ event: "text_delta", data: '{"event":"text_delta","delta":"Hi"}' }]);
  });

  it("handles CRLF line endings", () => {
    const frames = parseSseText(
      'event: error\r\ndata: {"event":"error","code":"X","message":"Y"}\r\n\r\n',
    );
    expect(frames).toHaveLength(1);
    expect(frames[0]?.event).toBe("error");
  });

  it("reassembles frames split across chunks", () => {
    const parser = createSseParser();
    expect(parser.push('event: text_delta\ndata: {"event":"text_delta","del')).toEqual([]);
    const frames = parser.push('ta":"lo"}\n\n');
    expect(frames).toEqual([{ event: "text_delta", data: '{"event":"text_delta","delta":"lo"}' }]);
  });

  it("yields multiple events from one chunk", () => {
    const frames = parseSseText(
      [
        'event: tool_call\ndata: {"event":"tool_call","callId":"1","toolName":"topSellers","args":{}}',
        "",
        'event: text_delta\ndata: {"event":"text_delta","delta":"A"}',
        "",
        "",
      ].join("\n"),
    );
    expect(frames).toHaveLength(2);
    expect(frames.map((f) => f.event)).toEqual(["tool_call", "text_delta"]);
  });

  it("ignores comment lines and frames without data", () => {
    const frames = parseSseText(": keep-alive\n\nevent: ping\n\n");
    expect(frames).toEqual([]);
  });
});
