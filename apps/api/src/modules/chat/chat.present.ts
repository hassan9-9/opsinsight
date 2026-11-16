import type { ChatMessage, ChatThread, MessagePart } from "@opsinsight/shared";
import { messagePartSchema } from "@opsinsight/shared";

type ThreadRow = {
  id: string;
  datasetId: string;
  title: string;
  createdAt: Date;
  dataset?: { name: string } | null;
  messages?: { createdAt: Date }[];
};

type MessageRow = {
  id: string;
  threadId: string;
  role: "USER" | "ASSISTANT" | "TOOL";
  content: string;
  parts: unknown;
  createdAt: Date;
};

export function toChatThread(row: ThreadRow): ChatThread {
  const lastMessageAt = row.messages?.[0]?.createdAt;
  return {
    id: row.id,
    datasetId: row.datasetId,
    datasetName: row.dataset?.name,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    lastMessageAt: lastMessageAt ? lastMessageAt.toISOString() : null,
  };
}

export function toChatMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    threadId: row.threadId,
    role: row.role === "ASSISTANT" ? "ASSISTANT" : "USER",
    content: row.content,
    parts: parseParts(row.parts),
    createdAt: row.createdAt.toISOString(),
  };
}

export function parseParts(value: unknown): MessagePart[] {
  if (!Array.isArray(value)) return [];
  const parts: MessagePart[] = [];
  for (const item of value) {
    const parsed = messagePartSchema.safeParse(item);
    if (parsed.success) parts.push(parsed.data);
  }
  return parts;
}

export function titleFromContent(content: string): string {
  const trimmed = content.trim().replace(/\s+/g, " ");
  return trimmed.length <= 80 ? trimmed : `${trimmed.slice(0, 77)}...`;
}
