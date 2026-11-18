import type { ChatThread } from "@opsinsight/shared";

import { apiFetch } from "@/lib/api";

export async function fetchChatThreads(): Promise<ChatThread[]> {
  return apiFetch<ChatThread[]>("/chat/threads");
}
