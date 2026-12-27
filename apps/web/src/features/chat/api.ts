import {
  chatStreamEventSchema,
  type ChatStreamEvent,
  type ChatThread,
  type ChatThreadDetail,
  type CreateThreadRequest,
  type RenameThreadRequest,
  type SendMessageRequest,
} from "@opsinsight/shared";

import { apiFetch } from "@/lib/api";

import { createSseParser } from "./sse";

export async function fetchChatThreads(): Promise<ChatThread[]> {
  return apiFetch<ChatThread[]>("/chat/threads");
}

export async function fetchThread(id: string): Promise<ChatThreadDetail> {
  return apiFetch<ChatThreadDetail>(`/chat/threads/${id}`);
}

export async function createThread(body: CreateThreadRequest = {}): Promise<ChatThread> {
  return apiFetch<ChatThread>("/chat/threads", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function renameThread(id: string, body: RenameThreadRequest): Promise<ChatThread> {
  return apiFetch<ChatThread>(`/chat/threads/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export async function deleteThread(id: string): Promise<{ deleted: true }> {
  return apiFetch<{ deleted: true }>(`/chat/threads/${id}`, { method: "DELETE" });
}

export type SendMessageStreamOptions = {
  signal?: AbortSignal;
  onEvent: (event: ChatStreamEvent) => void;
};

/**
 * POST a message and consume the project-owned SSE stream.
 * Pre-stream HTTP errors are thrown as ApiError (envelope already parsed by apiFetch).
 */
export async function sendMessageStream(
  threadId: string,
  content: string,
  options: SendMessageStreamOptions,
): Promise<void> {
  const body: SendMessageRequest = { content };
  const response = await apiFetch<Response>(`/chat/threads/${threadId}/messages`, {
    method: "POST",
    body: JSON.stringify(body),
    parseEnvelope: false,
    signal: options.signal,
    headers: { Accept: "text/event-stream" },
  });

  if (!response.body) {
    throw new Error("Chat stream response had no body");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const parser = createSseParser();
  let sawTerminal = false;

  const handleFrames = (frames: ReturnType<typeof parser.push>) => {
    for (const frame of frames) {
      let json: unknown;
      try {
        json = JSON.parse(frame.data);
      } catch {
        if (process.env.NODE_ENV === "development") {
          console.warn("[chat sse] invalid JSON in data frame", frame.data);
        }
        continue;
      }

      // Prefer the event name from the SSE `event:` line when the payload omits it.
      const candidate =
        typeof json === "object" && json !== null && !("event" in json)
          ? { ...(json as object), event: frame.event }
          : json;

      const parsed = chatStreamEventSchema.safeParse(candidate);
      if (!parsed.success) {
        if (process.env.NODE_ENV === "development") {
          console.warn("[chat sse] dropped invalid event", parsed.error.flatten(), candidate);
        }
        continue;
      }

      options.onEvent(parsed.data);
      if (parsed.data.event === "message_end" || parsed.data.event === "error") {
        sawTerminal = true;
      }
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      handleFrames(parser.push(decoder.decode(value, { stream: true })));
      if (sawTerminal) break;
    }
    handleFrames(parser.push(decoder.decode()));
    handleFrames(parser.flush());
  } finally {
    try {
      await reader.cancel();
    } catch {
      // ignore
    }
  }
}
