import type { ChatStreamEvent, MessagePart } from "@opsinsight/shared";

/** Rebuilds ASSISTANT message parts and narrative text from the SSE event sequence. */
export function accumulateFromEvents(events: ChatStreamEvent[]): {
  content: string;
  parts: MessagePart[];
} {
  let content = "";
  const parts: MessagePart[] = [];

  for (const event of events) {
    switch (event.event) {
      case "text_delta":
        content += event.delta;
        break;
      case "tool_call":
        parts.push({
          type: "tool_call",
          callId: event.callId,
          toolName: event.toolName,
          args: event.args,
        });
        break;
      case "tool_result":
        parts.push({
          type: "tool_result",
          callId: event.callId,
          toolName: event.toolName,
          status: event.status,
          result: event.result,
          error: event.error,
        });
        break;
      case "chart":
        parts.push({
          type: "chart",
          callId: event.callId,
          spec: event.spec,
        });
        break;
      case "computed_by":
        parts.push({ type: "computed_by", calls: event.calls });
        break;
      case "error":
        parts.push({
          type: "text",
          text: `[${event.code}] ${event.message}`,
        });
        break;
      default:
        break;
    }
  }

  if (content) {
    parts.push({ type: "text", text: content });
  }

  return { content, parts };
}
