"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { activateDataset, fetchActiveDataset, fetchDatasets } from "@/features/datasets/api";
import { isApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

export function DatasetSwitcher() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const activeQuery = useQuery({
    queryKey: queryKeys.datasets.active(),
    queryFn: fetchActiveDataset,
  });

  const listQuery = useQuery({
    queryKey: queryKeys.datasets.list(),
    queryFn: fetchDatasets,
    enabled: open,
  });

  const activateMutation = useMutation({
    mutationFn: activateDataset,
    onSuccess: async () => {
      setOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.datasets.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.chat.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports.all }),
      ]);
      toast.success("Active dataset updated");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Could not activate dataset");
    },
  });

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const active = activeQuery.data?.dataset ?? null;
  const readyDatasets = (listQuery.data ?? []).filter((d) => d.status === "READY");

  return (
    <div ref={rootRef} className="relative min-w-0">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="max-w-full gap-2"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="truncate">
          {activeQuery.isLoading ? "Loading dataset…" : active ? active.name : "No active dataset"}
        </span>
        <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
      </Button>

      {open ? (
        <div
          id={listId}
          role="listbox"
          aria-label="Select active dataset"
          className="absolute right-0 z-40 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-1 shadow-md"
        >
          {listQuery.isLoading ? (
            <p className="px-3 py-2 text-sm text-muted-foreground">Loading…</p>
          ) : readyDatasets.length === 0 ? (
            <p className="px-3 py-2 text-sm text-muted-foreground">No READY datasets</p>
          ) : (
            readyDatasets.map((dataset) => {
              const selected = dataset.id === active?.id;
              return (
                <button
                  key={dataset.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  disabled={activateMutation.isPending || selected}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm",
                    "hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
                    selected && "bg-muted",
                    "disabled:opacity-60",
                  )}
                  onClick={() => activateMutation.mutate(dataset.id)}
                >
                  <span className="min-w-0 truncate font-medium">{dataset.name}</span>
                  <StatusBadge kind="dataset" status={dataset.status} />
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
