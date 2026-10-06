"use client";

import { useCallback, useEffect, useState, useTransition } from "react";

import { isApiSuccess, type ApiResponse, type Liveness, type Readiness } from "@opsinsight/shared";

import { Button } from "@/components/ui/button";

type State<T> =
  | { kind: "loading" }
  | { kind: "ok"; data: T; correlationId: string | null }
  | { kind: "error"; message: string; correlationId: string | null };

async function fetchEnvelope<T>(path: string): Promise<State<T>> {
  try {
    const response = await fetch(path, { headers: { accept: "application/json" } });
    const correlationId = response.headers.get("x-request-id");
    const body = (await response.json()) as ApiResponse<T>;
    if (isApiSuccess(body)) {
      return { kind: "ok", data: body.data, correlationId };
    }
    return { kind: "error", message: `${body.error.code}: ${body.error.message}`, correlationId };
  } catch (error) {
    return {
      kind: "error",
      message: error instanceof Error ? error.message : "Request failed",
      correlationId: null,
    };
  }
}

export function HealthPanel() {
  const [live, setLive] = useState<State<Liveness>>({ kind: "loading" });
  const [ready, setReady] = useState<State<Readiness>>({ kind: "loading" });
  const [isPending, startTransition] = useTransition();

  const refresh = useCallback(() => {
    startTransition(async () => {
      const [l, r] = await Promise.all([
        fetchEnvelope<Liveness>("/api/v1/health"),
        fetchEnvelope<Readiness>("/api/v1/health/ready"),
      ]);
      setLive(l);
      setReady(r);
    });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <div className="space-y-4">
      <Button onClick={refresh} disabled={isPending}>
        {isPending ? "Checking..." : "Re-check"}
      </Button>

      <Section title="Liveness (/api/v1/health)" state={live} />
      <Section title="Readiness (/api/v1/health/ready)" state={ready} />
    </div>
  );
}

function Section<T>({ title, state }: { title: string; state: State<T> }) {
  return (
    <section className="rounded-lg border p-4">
      <h2 className="mb-2 text-sm font-medium">{title}</h2>
      {state.kind === "loading" ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : state.kind === "error" ? (
        <div className="space-y-1">
          <p className="text-sm text-red-600">{state.message}</p>
          <CorrelationId id={state.correlationId} />
        </div>
      ) : (
        <div className="space-y-1">
          <pre className="overflow-x-auto rounded bg-neutral-100 p-3 text-xs dark:bg-neutral-900">
            {JSON.stringify(state.data, null, 2)}
          </pre>
          <CorrelationId id={state.correlationId} />
        </div>
      )}
    </section>
  );
}

function CorrelationId({ id }: { id: string | null }) {
  if (!id) return null;
  return (
    <p className="text-xs text-muted-foreground">
      correlation id: <code>{id}</code>
    </p>
  );
}
