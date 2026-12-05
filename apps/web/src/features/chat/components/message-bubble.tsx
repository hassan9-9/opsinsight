"use client";

import type { FinishReason, MessagePart } from "@opsinsight/shared";

import { cn } from "@/lib/utils";

import { ComputedByPanel } from "./computed-by-panel";
import { MarkdownLite } from "./markdown-lite";
import { ToolChart } from "./tool-chart";
import { ToolResultTable } from "./tool-result-table";

type MessageBubbleProps = {
  role: "USER" | "ASSISTANT";
  content?: string;
  parts?: MessagePart[];
  finishReason?: FinishReason | null;
  streaming?: boolean;
  streamError?: { code: string; message: string } | null;
};

export function MessageBubble({
  role,
  content,
  parts = [],
  finishReason = null,
  streaming = false,
  streamError = null,
}: MessageBubbleProps) {
  const isUser = role === "USER";
  const hasText = parts.some((p) => p.type === "text" && p.text.length > 0) || Boolean(content);

  return (
    <div className={cn("flex w-full", isUser ? "justify-end" : "justify-start")} data-role={role}>
      <div
        className={cn(
          "max-w-[min(100%,42rem)] space-y-3 rounded-2xl px-4 py-3",
          isUser ? "bg-primary text-primary-foreground" : "bg-muted/60 text-foreground",
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap text-sm">{content}</p>
        ) : (
          <>
            {streaming && !hasText ? (
              <p className="text-sm text-muted-foreground" aria-live="polite">
                Thinking…
              </p>
            ) : null}
            <AssistantParts parts={parts} fallbackText={content} />
            {finishReason && finishReason !== "stop" ? (
              <FinishReasonTag reason={finishReason} />
            ) : null}
            {streamError ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-2 py-1 text-sm text-destructive">
                {streamError.code}: {streamError.message}
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

function AssistantParts({ parts, fallbackText }: { parts: MessagePart[]; fallbackText?: string }) {
  if (parts.length === 0 && fallbackText) {
    return <MarkdownLite text={fallbackText} />;
  }

  return (
    <div className="space-y-3">
      {parts.map((part, index) => {
        switch (part.type) {
          case "text":
            return <MarkdownLite key={`text-${index}`} text={part.text} />;
          case "tool_call":
            // Visible evidence lives in tool_result / computed_by; keep call silent in the bubble.
            return null;
          case "tool_result":
            if (part.status === "OK" && part.result) {
              return (
                <div key={part.callId} className="space-y-3">
                  <ToolResultTable result={part.result} />
                </div>
              );
            }
            return (
              <p
                key={part.callId}
                className="rounded-lg border border-border bg-background/60 px-2 py-1 text-xs text-muted-foreground"
              >
                {part.toolName}: {part.status}
                {part.error ? ` — ${part.error}` : null}
              </p>
            );
          case "chart":
            return <ToolChart key={`chart-${part.callId}`} callId={part.callId} parts={parts} />;
          case "computed_by":
            return <ComputedByPanel key={`computed-${index}`} calls={part.calls} />;
          default:
            return null;
        }
      })}
    </div>
  );
}

function FinishReasonTag({ reason }: { reason: FinishReason }) {
  const label =
    reason === "refused"
      ? "Not answerable from this dataset"
      : reason === "tool_limit"
        ? "Stopped after the tool-call limit"
        : reason === "length"
          ? "Answer was cut off"
          : reason === "error"
            ? "Answer ended with an error"
            : null;
  if (!label) return null;
  return (
    <p className="text-xs text-muted-foreground" data-testid="finish-reason">
      {label}
    </p>
  );
}
