"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { isApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import type { ChatThread } from "@opsinsight/shared";

import { fetchActiveDataset } from "@/features/datasets/api";

import { createThread, deleteThread, fetchChatThreads, renameThread } from "./api";

type AskLayoutProps = {
  children: ReactNode;
};

function formatLastMessage(iso: string | null | undefined): string {
  if (!iso) return "No messages";
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AskLayout({ children }: AskLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  const threadsQuery = useQuery({
    queryKey: queryKeys.chat.threads(),
    queryFn: fetchChatThreads,
  });

  const activeQuery = useQuery({
    queryKey: queryKeys.datasets.active(),
    queryFn: fetchActiveDataset,
  });

  const activeReady = activeQuery.data?.dataset?.status === "READY";

  const createMutation = useMutation({
    mutationFn: () => createThread({}),
    onSuccess: async (thread) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.chat.threads() });
      router.push(`/ask/${thread.id}`);
    },
    onError: (error) => {
      if (isApiError(error) && error.status === 409) {
        toast.error(error.message || "Activate a READY dataset first");
        return;
      }
      toast.error(isApiError(error) ? error.message : "Could not create thread");
    },
  });

  return (
    <div className="mx-auto flex h-[calc(100vh-3.5rem-3rem)] max-w-6xl gap-0 overflow-hidden rounded-xl border border-border lg:h-[calc(100vh-3.5rem-4rem)]">
      <aside className="flex w-full max-w-xs shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground">
        <div className="flex items-center justify-between gap-2 border-b border-sidebar-border p-3">
          <h1 className="text-sm font-semibold">Ask</h1>
          <span title={!activeReady ? "Activate a READY dataset to start a thread" : undefined}>
            <Button
              type="button"
              size="sm"
              disabled={!activeReady || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              New thread
            </Button>
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {threadsQuery.isLoading ? (
            <LoadingState label="Loading threads…" />
          ) : threadsQuery.isError ? (
            <ErrorState
              message={
                isApiError(threadsQuery.error)
                  ? threadsQuery.error.message
                  : "Could not load threads"
              }
              onRetry={() => void threadsQuery.refetch()}
            />
          ) : (threadsQuery.data ?? []).length === 0 ? (
            <EmptyState
              title="No threads yet"
              description={
                activeReady
                  ? "Create a thread to ask about your active dataset."
                  : "Activate a READY dataset, then create a thread."
              }
            />
          ) : (
            <ul className="space-y-1">
              {(threadsQuery.data ?? []).map((thread) => (
                <ThreadListItem
                  key={thread.id}
                  thread={thread}
                  active={pathname === `/ask/${thread.id}`}
                />
              ))}
            </ul>
          )}
        </div>
      </aside>
      <section className="flex min-w-0 flex-1 flex-col bg-background">{children}</section>
    </div>
  );
}

function ThreadListItem({ thread, active }: { thread: ChatThread; active: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLLIElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen]);

  const renameMutation = useMutation({
    mutationFn: (title: string) => renameThread(thread.id, { title }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.chat.threads() });
      await queryClient.invalidateQueries({ queryKey: queryKeys.chat.thread(thread.id) });
      setMenuOpen(false);
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Rename failed");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteThread(thread.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.chat.threads() });
      queryClient.removeQueries({ queryKey: queryKeys.chat.thread(thread.id) });
      setMenuOpen(false);
      router.push("/ask");
      toast.success("Thread deleted");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Delete failed");
    },
  });

  return (
    <li ref={rootRef} className="relative">
      <div
        className={cn(
          "flex items-start gap-1 rounded-lg",
          active ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/70",
        )}
      >
        <Link
          href={`/ask/${thread.id}`}
          className="min-w-0 flex-1 px-3 py-2 text-left"
          aria-current={active ? "page" : undefined}
        >
          <p className="truncate text-sm font-medium">{thread.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {thread.datasetName ?? "Dataset"}
          </p>
          <p className="text-xs text-muted-foreground">{formatLastMessage(thread.lastMessageAt)}</p>
        </Link>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          className="mt-2 mr-1"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          aria-label={`Thread actions for ${thread.title}`}
          onClick={() => setMenuOpen((value) => !value)}
        >
          ···
        </Button>
      </div>
      {menuOpen ? (
        <div
          id={menuId}
          role="menu"
          className="absolute right-1 z-20 mt-1 w-40 rounded-lg border border-border bg-popover p-1 shadow-md"
        >
          <button
            type="button"
            role="menuitem"
            className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
            onClick={() => {
              const next = window.prompt("Rename thread", thread.title);
              if (next && next.trim()) renameMutation.mutate(next.trim());
            }}
          >
            Rename
          </button>
          <button
            type="button"
            role="menuitem"
            className="w-full rounded-md px-2 py-1.5 text-left text-sm text-destructive hover:bg-muted"
            onClick={() => {
              if (window.confirm(`Delete “${thread.title}”?`)) deleteMutation.mutate();
            }}
          >
            Delete
          </button>
        </div>
      ) : null}
    </li>
  );
}
