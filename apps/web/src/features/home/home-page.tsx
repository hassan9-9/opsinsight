"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Section,
  StatusBadge,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchChatThreads } from "@/features/chat/api";
import { fetchActiveDataset } from "@/features/datasets/api";
import { fetchReports } from "@/features/reports/api";
import { isApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

export function HomePage() {
  const activeQuery = useQuery({
    queryKey: queryKeys.datasets.active(),
    queryFn: fetchActiveDataset,
  });

  const threadsQuery = useQuery({
    queryKey: queryKeys.chat.threads(),
    queryFn: fetchChatThreads,
  });

  const reportsQuery = useQuery({
    queryKey: queryKeys.reports.list(),
    queryFn: fetchReports,
  });

  const active = activeQuery.data?.dataset ?? null;
  const recentThreads = (threadsQuery.data ?? []).slice(0, 5);
  const recentReports = (reportsQuery.data ?? []).slice(0, 5);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <PageHeader
        title="Home"
        description="Your active dataset and recent activity."
        actions={
          <Link href="/ask" className={cn(buttonVariants())}>
            Ask a question
          </Link>
        }
      />

      <Section title="Active dataset">
        {activeQuery.isLoading ? (
          <LoadingState label="Loading active dataset…" />
        ) : activeQuery.isError ? (
          <ErrorState
            message={
              isApiError(activeQuery.error) ? activeQuery.error.message : "Could not load dataset"
            }
            correlationId={
              isApiError(activeQuery.error) ? activeQuery.error.correlationId : undefined
            }
            onRetry={() => void activeQuery.refetch()}
          />
        ) : active ? (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{active.name}</CardTitle>
                <StatusBadge kind="dataset" status={active.status} />
              </div>
              <CardDescription>
                Source {active.source}
                {active.dateFrom && active.dateTo
                  ? ` · ${active.dateFrom} to ${active.dateTo}`
                  : null}
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {active.rowCounts ? (
                <p>
                  {active.rowCounts.stores} stores · {active.rowCounts.products} products ·{" "}
                  {active.rowCounts.salesLines.toLocaleString()} sales lines
                </p>
              ) : (
                <p>Row counts unavailable.</p>
              )}
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            title="No active dataset"
            description="Activate a READY dataset from the header switcher, or open Data to create one."
            action={
              <Link href="/data" className={cn(buttonVariants({ variant: "outline" }))}>
                Go to Data
              </Link>
            }
          />
        )}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Recent questions" description="Latest Ask threads.">
          {threadsQuery.isLoading ? (
            <LoadingState />
          ) : threadsQuery.isError ? (
            <ErrorState
              message={
                isApiError(threadsQuery.error)
                  ? threadsQuery.error.message
                  : "Could not load threads"
              }
              onRetry={() => void threadsQuery.refetch()}
            />
          ) : recentThreads.length === 0 ? (
            <EmptyState
              title="No questions yet"
              description="Start a conversation from Ask."
              action={
                <Link
                  href="/ask"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  Open Ask
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {recentThreads.map((thread) => (
                <li key={thread.id}>
                  <Link
                    href={`/ask/${thread.id}`}
                    className="block px-4 py-3 text-sm hover:bg-muted/40"
                  >
                    <p className="font-medium">{thread.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {thread.datasetName ?? thread.datasetId}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Recent reports" description="Detail pages arrive in P7c.">
          {reportsQuery.isLoading ? (
            <LoadingState />
          ) : reportsQuery.isError ? (
            <ErrorState
              message={
                isApiError(reportsQuery.error)
                  ? reportsQuery.error.message
                  : "Could not load reports"
              }
              onRetry={() => void reportsQuery.refetch()}
            />
          ) : recentReports.length === 0 ? (
            <EmptyState
              title="No reports yet"
              description="Weekly reports will appear here after you generate one."
              action={
                <Link
                  href="/reports"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  Open Reports
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {recentReports.map((report) => (
                <li key={report.id}>
                  <Link
                    href={`/reports/${report.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">Week of {report.weekStart}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {report.datasetName ?? report.datasetId}
                      </p>
                    </div>
                    <StatusBadge kind="report" status={report.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
