import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

type ErrorStateProps = {
  title?: string;
  message: string;
  correlationId?: string;
  onRetry?: () => void;
  action?: ReactNode;
};

export function ErrorState({
  title = "Something went wrong",
  message,
  correlationId,
  onRetry,
  action,
}: ErrorStateProps) {
  return (
    <div
      className="flex flex-col items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-6"
      role="alert"
    >
      <div className="space-y-1">
        <p className="text-sm font-medium text-destructive">{title}</p>
        <p className="text-sm text-muted-foreground">{message}</p>
        {correlationId ? (
          <p className="font-mono text-xs text-muted-foreground">Ref: {correlationId}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {onRetry ? (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
        {action}
      </div>
    </div>
  );
}
