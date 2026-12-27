"use client";

import { useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";

const MAX_LENGTH = 4000;

export type ComposerProps = {
  disabled?: boolean;
  streaming?: boolean;
  onSend: (content: string) => void;
  onStop?: () => void;
  initialValue?: string;
};

export function Composer({
  disabled = false,
  streaming = false,
  onSend,
  onStop,
  initialValue = "",
}: ComposerProps) {
  const [value, setValue] = useState(initialValue);

  function submit() {
    const trimmed = value.trim();
    if (!trimmed || disabled || streaming) return;
    onSend(trimmed);
    setValue("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <div className="space-y-2 border-t border-border bg-background p-3">
      <textarea
        className="min-h-24 w-full resize-y rounded-xl border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
        value={value}
        maxLength={MAX_LENGTH}
        disabled={disabled || streaming}
        placeholder="Ask about sales or inventory…"
        aria-label="Message"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {value.length}/{MAX_LENGTH}
        </span>
        <div className="flex gap-2">
          {streaming ? (
            <Button type="button" variant="outline" size="sm" onClick={onStop}>
              Stop
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={disabled || value.trim().length === 0}
              onClick={submit}
            >
              Send
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
