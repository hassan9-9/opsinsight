import type { ChatStreamEvent, FinishReason, MessagePart } from "@opsinsight/shared";

export type StreamReduction = {
  messageId: string | null;
  threadId: string | null;
  /** Non-text parts in arrival order (matches API accumulateFromEvents). */
  parts: MessagePart[];
  /** Narrative text accumulated from text_delta (appended as a final text part). */
  text: string;
  finishReason: FinishReason | null;
  error: { code: string; message: string } | null;
  usage: {
    promptTokens: number;
    completionTokens: number;
    model: string;
  } | null;
};

export function emptyStreamReduction(): StreamReduction {
  return {
    messageId: null,
    threadId: null,
    parts: [],
    text: "",
    finishReason: null,
    error: null,
    usage: null,
  };
}

/** Parts in the same order the API persists on the ASSISTANT message. */
export function partsForRender(state: StreamReduction): MessagePart[] {
  if (!state.text) return state.parts;
  return [...state.parts, { type: "text", text: state.text }];
}

/**
 * Fold ChatStreamEvent[] into the same MessagePart[] shape the API persists
 * (`parts-from-events.ts`): tool/chart/computed_by in arrival order, all text
 * deltas concatenated into one trailing text part.
 */
export function reduceStreamEvents(
  events: ChatStreamEvent[],
  initial: StreamReduction = emptyStreamReduction(),
): StreamReduction {
  let state = { ...initial, parts: [...initial.parts] };

  for (const event of events) {
    state = reduceStreamEvent(state, event);
  }
  return state;
}

export function reduceStreamEvent(state: StreamReduction, event: ChatStreamEvent): StreamReduction {
  switch (event.event) {
    case "message_start":
      return {
        ...state,
        messageId: event.messageId,
        threadId: event.threadId,
        error: null,
      };
    case "text_delta":
      return { ...state, text: state.text + event.delta };
    case "tool_call":
      return {
        ...state,
        parts: [
          ...state.parts,
          {
            type: "tool_call",
            callId: event.callId,
            toolName: event.toolName,
            args: event.args,
          },
        ],
      };
    case "tool_result":
      return {
        ...state,
        parts: [
          ...state.parts,
          {
            type: "tool_result",
            callId: event.callId,
            toolName: event.toolName,
            status: event.status,
            result: event.result,
            error: event.error,
          },
        ],
      };
    case "chart":
      return {
        ...state,
        parts: [
          ...state.parts,
          {
            type: "chart",
            callId: event.callId,
            spec: event.spec,
          },
        ],
      };
    case "computed_by":
      return {
        ...state,
        parts: [
          ...state.parts,
          {
            type: "computed_by",
            calls: event.calls,
          },
        ],
      };
    case "message_end":
      return {
        ...state,
        messageId: event.messageId,
        finishReason: event.finishReason,
        usage: event.usage,
      };
    case "error":
      return {
        ...state,
        error: { code: event.code, message: event.message },
        finishReason: state.finishReason ?? "error",
        // Mirror API: surface the error as a text part when no narrative exists yet.
        text: state.text || `[${event.code}] ${event.message}`,
      };
    default:
      return state;
  }
}
