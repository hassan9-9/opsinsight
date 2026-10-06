import { randomUUID } from "node:crypto";

import type { IncomingMessage, ServerResponse } from "node:http";

export const CORRELATION_ID_HEADER = "x-request-id";

// pino-http augments IncomingMessage with `id?: ReqId` (string | number | object).
type WithId = IncomingMessage & { id?: unknown };

/**
 * Express middleware: reuse an incoming X-Request-Id (so upstream proxies and the web app can
 * correlate) or generate one. The id is stored on req.id, which nestjs-pino reads for every log
 * line, and echoed back in the response header so clients can quote it in bug reports.
 */
export function correlationIdMiddleware(
  req: WithId,
  res: ServerResponse,
  next: (err?: unknown) => void,
): void {
  const incoming = req.headers[CORRELATION_ID_HEADER];
  const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
  const id = isSafeId(candidate) ? candidate : randomUUID();
  req.id = id;
  res.setHeader(CORRELATION_ID_HEADER, id);
  next();
}

export function getCorrelationId(req: WithId): string {
  return typeof req.id === "string" || typeof req.id === "number" ? String(req.id) : "unknown";
}

/** Accept only short, printable ids to avoid log injection from untrusted headers. */
function isSafeId(value: string | undefined): value is string {
  return typeof value === "string" && /^[A-Za-z0-9._:-]{8,128}$/.test(value);
}
