/** Stable TanStack Query keys per feature area. */

export const queryKeys = {
  auth: {
    me: ["auth", "me"] as const,
  },
  datasets: {
    all: ["datasets"] as const,
    list: () => [...queryKeys.datasets.all, "list"] as const,
    active: () => [...queryKeys.datasets.all, "active"] as const,
    detail: (id: string) => [...queryKeys.datasets.all, "detail", id] as const,
  },
  chat: {
    all: ["chat"] as const,
    threads: () => [...queryKeys.chat.all, "threads"] as const,
    thread: (id: string) => [...queryKeys.chat.all, "thread", id] as const,
  },
  reports: {
    all: ["reports"] as const,
    list: () => [...queryKeys.reports.all, "list"] as const,
    detail: (id: string) => [...queryKeys.reports.all, "detail", id] as const,
  },
  audit: {
    all: ["audit"] as const,
    toolCalls: (filters: Record<string, unknown>) =>
      [...queryKeys.audit.all, "tool-calls", filters] as const,
    llmCalls: (filters: Record<string, unknown>) =>
      [...queryKeys.audit.all, "llm-calls", filters] as const,
    usageDaily: () => [...queryKeys.audit.all, "usage-daily"] as const,
  },
  users: {
    all: ["users"] as const,
    list: () => [...queryKeys.users.all, "list"] as const,
  },
} as const;
