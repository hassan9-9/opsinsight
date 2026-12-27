"use client";

import type { ChatMessage, ChatStreamEvent, FinishReason, MessagePart } from "@opsinsight/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ApiError, isApiError } from "@/lib/api";
import { getFormatConfig } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";

import { fetchThread, sendMessageStream } from "./api";
import { Composer } from "./components/composer";
import { MessageBubble } from "./components/message-bubble";
import {
  emptyStreamReduction,
  partsForRender,
  reduceStreamEvent,
  type StreamReduction,
} from "./reduce-stream";
import { REFERENCE_QUESTIONS } from "./reference-questions";

type ThreadViewProps = {
  threadId: string;
};

type LiveAssistant = {
  parts: MessagePart[];
  finishReason: FinishReason | null;
  error: { code: string; message: string } | null;
  streaming: boolean;
};

type CapBanner = {
  code: "AI_DAILY_CAP_EXCEEDED" | "AI_NOT_CONFIGURED" | "CONFLICT";
  message: string;
  resetAt?: string;
};

export function ThreadView({ threadId }: ThreadViewProps) {
  const queryClient = useQueryClient();
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const [liveUser, setLiveUser] = useState<string | null>(null);
  const [liveAssistant, setLiveAssistant] = useState<LiveAssistant | null>(null);
  const [banner, setBanner] = useState<CapBanner | null>(null);

  const threadQuery = useQuery({
    queryKey: queryKeys.chat.thread(threadId),
    queryFn: () => fetchThread(threadId),
  });

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, [threadId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [threadQuery.data?.messages.length, liveAssistant?.parts, liveUser]);

  async function handleSend(content: string) {
    setBanner(null);
    setLiveUser(content);
    setLiveAssistant({
      parts: [],
      finishReason: null,
      error: null,
      streaming: true,
    });

    const controller = new AbortController();
    abortRef.current = controller;
    let reduction: StreamReduction = emptyStreamReduction();

    try {
      await sendMessageStream(threadId, content, {
        signal: controller.signal,
        onEvent: (event: ChatStreamEvent) => {
          reduction = reduceStreamEvent(reduction, event);
          setLiveAssistant({
            parts: partsForRender(reduction),
            finishReason: reduction.finishReason,
            error: reduction.error,
            streaming: event.event !== "message_end" && event.event !== "error",
          });
        },
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.chat.thread(threadId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.chat.threads() }),
      ]);
      setLiveUser(null);
      setLiveAssistant(null);
    } catch (error) {
      if (controller.signal.aborted) {
        setLiveAssistant((prev) =>
          prev
            ? {
                ...prev,
                streaming: false,
                error: prev.error ?? { code: "ABORTED", message: "Stopped" },
              }
            : null,
        );
        return;
      }

      if (error instanceof ApiError) {
        handlePreStreamError(error);
      } else {
        toast.error(error instanceof Error ? error.message : "Stream failed");
      }
      setLiveAssistant((prev) => (prev ? { ...prev, streaming: false } : null));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  function handlePreStreamError(error: ApiError) {
    if (error.code === "AI_DAILY_CAP_EXCEEDED") {
      const resetAt =
        error.details &&
        typeof error.details === "object" &&
        error.details !== null &&
        "resetAt" in error.details
          ? String((error.details as { resetAt: unknown }).resetAt)
          : undefined;
      const message = formatCapMessage(error.message, resetAt);
      toast.error(message);
      setBanner({ code: "AI_DAILY_CAP_EXCEEDED", message, resetAt });
      return;
    }
    if (error.code === "AI_NOT_CONFIGURED" || error.status === 503) {
      setBanner({
        code: "AI_NOT_CONFIGURED",
        message:
          error.message ||
          "The server has no AI provider configured. Set AI_API_KEY on the API to enable Ask.",
      });
      return;
    }
    if (error.status === 409) {
      setBanner({
        code: "CONFLICT",
        message: error.message || "Activate a READY dataset before asking.",
      });
      return;
    }
    toast.error(error.message);
  }

  function handleStop() {
    abortRef.current?.abort();
  }

  if (threadQuery.isLoading) {
    return <LoadingState label="Loading thread…" />;
  }

  if (threadQuery.isError || !threadQuery.data) {
    return (
      <div className="p-6">
        <ErrorState
          message={isApiError(threadQuery.error) ? threadQuery.error.message : "Thread not found"}
          correlationId={
            isApiError(threadQuery.error) ? threadQuery.error.correlationId : undefined
          }
          onRetry={() => void threadQuery.refetch()}
        />
      </div>
    );
  }

  const messages = threadQuery.data.messages;
  const streaming = Boolean(liveAssistant?.streaming);
  const showStarters = messages.length === 0 && !liveUser;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="border-b border-border px-4 py-3">
        <h2 className="truncate text-sm font-semibold">{threadQuery.data.title}</h2>
        <p className="truncate text-xs text-muted-foreground">
          {threadQuery.data.datasetName ?? threadQuery.data.datasetId}
        </p>
      </header>

      {banner ? <StreamBanner banner={banner} onDismiss={() => setBanner(null)} /> : null}

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {showStarters ? (
          <div className="space-y-3">
            <EmptyState
              title="Ask a question"
              description="Pick a starter or type your own. Answers use only allowlisted tools on this dataset."
            />
            <ul className="grid gap-2 sm:grid-cols-2">
              {REFERENCE_QUESTIONS.map((question) => (
                <li key={question}>
                  <button
                    type="button"
                    className="h-full w-full rounded-xl border border-border px-3 py-2 text-left text-sm hover:bg-muted"
                    disabled={streaming}
                    onClick={() => void handleSend(question)}
                  >
                    {question}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {messages.map((message) => (
          <PersistedMessage key={message.id} message={message} />
        ))}

        {liveUser ? <MessageBubble role="USER" content={liveUser} /> : null}
        {liveAssistant ? (
          <MessageBubble
            role="ASSISTANT"
            parts={liveAssistant.parts}
            finishReason={liveAssistant.finishReason}
            streaming={liveAssistant.streaming}
            streamError={liveAssistant.error}
          />
        ) : null}
        <div ref={bottomRef} />
      </div>

      <Composer
        streaming={streaming}
        disabled={false}
        onSend={(content) => void handleSend(content)}
        onStop={handleStop}
      />
    </div>
  );
}

function PersistedMessage({ message }: { message: ChatMessage }) {
  const finishReason = extractFinishReason(message);
  return (
    <MessageBubble
      role={message.role}
      content={message.content}
      parts={message.parts}
      finishReason={finishReason}
    />
  );
}

function extractFinishReason(message: ChatMessage): FinishReason | null {
  // Finish reason is not stored on ChatMessage; refusal is typically a short text part.
  // Detect common refusal phrasing only when no tool_result parts exist and content is short.
  if (message.role !== "ASSISTANT") return null;
  const hasTools = message.parts.some((p) => p.type === "tool_result" || p.type === "tool_call");
  if (
    !hasTools &&
    /not answerable|cannot forecast|outside the dataset|refuse/i.test(message.content)
  ) {
    return "refused";
  }
  return null;
}

function StreamBanner({ banner, onDismiss }: { banner: CapBanner; onDismiss: () => void }) {
  return (
    <div
      className="flex items-start justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950"
      role="status"
      data-testid="stream-banner"
    >
      <p>{banner.message}</p>
      <Button type="button" size="xs" variant="ghost" onClick={onDismiss}>
        Dismiss
      </Button>
    </div>
  );
}

function formatCapMessage(fallback: string, resetAt?: string): string {
  if (!resetAt) return fallback;
  try {
    const formatted = new Intl.DateTimeFormat(getFormatConfig().locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(resetAt));
    return `${fallback} Resets at ${formatted}.`;
  } catch {
    return `${fallback} Resets at ${resetAt}.`;
  }
}
