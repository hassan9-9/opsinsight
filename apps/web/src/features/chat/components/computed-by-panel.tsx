"use client";

import type { MessagePart } from "@opsinsight/shared";
import { useId, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type ComputedByCall = Extract<MessagePart, { type: "computed_by" }>["calls"][number];

type ComputedByPanelProps = {
  calls: ComputedByCall[];
};

export function ComputedByPanel({ calls }: ComputedByPanelProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="rounded-xl border border-border">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full justify-between rounded-xl px-3"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span>How this was computed</span>
        <span className="text-muted-foreground">{open ? "Hide" : "Show"}</span>
      </Button>
      {open ? (
        <ul id={panelId} className="space-y-3 border-t border-border p-3 text-sm">
          {calls.map((call) => (
            <li key={call.callId} className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{call.toolName}</span>
                <Badge
                  variant={
                    call.status === "OK"
                      ? "success"
                      : call.status === "INVALID_ARGS"
                        ? "warning"
                        : "danger"
                  }
                >
                  {call.status}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {call.rowCount} rows · {call.durationMs} ms
                </span>
              </div>
              <pre className="overflow-x-auto rounded-lg bg-muted/50 p-2 font-mono text-xs">
                {JSON.stringify(call.args, null, 2)}
              </pre>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
