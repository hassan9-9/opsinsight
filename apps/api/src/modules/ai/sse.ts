import type { ChatStreamEvent } from "@opsinsight/shared";

/** Encodes a project-owned chat stream event as an SSE frame. */
export function encodeSse(event: ChatStreamEvent): string {
  return `event: ${event.event}\ndata: ${JSON.stringify(event)}\n\n`;
}
