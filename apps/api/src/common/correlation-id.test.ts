import { describe, expect, it, vi } from "vitest";

import { correlationIdMiddleware, getCorrelationId } from "./correlation-id";

function fakeReq(headers: Record<string, string> = {}) {
  return { headers, id: undefined as unknown };
}

function fakeRes() {
  const headers: Record<string, string> = {};
  return {
    headers,
    setHeader: vi.fn((name: string, value: string) => {
      headers[name] = value;
    }),
  };
}

describe("correlationIdMiddleware", () => {
  it("generates an id when none is supplied and echoes it", () => {
    const req = fakeReq();
    const res = fakeRes();
    const next = vi.fn();
    correlationIdMiddleware(req as never, res as never, next);
    expect(next).toHaveBeenCalledOnce();
    expect(typeof req.id).toBe("string");
    expect(res.headers["x-request-id"]).toBe(req.id);
  });

  it("reuses a safe incoming id", () => {
    const req = fakeReq({ "x-request-id": "web-1234-abcd" });
    const res = fakeRes();
    correlationIdMiddleware(req as never, res as never, vi.fn());
    expect(req.id).toBe("web-1234-abcd");
  });

  it("rejects unsafe incoming ids", () => {
    const req = fakeReq({ "x-request-id": "bad id\nwith newline" });
    const res = fakeRes();
    correlationIdMiddleware(req as never, res as never, vi.fn());
    expect(req.id).not.toContain("\n");
    expect(getCorrelationId(req as never)).toBe(req.id);
  });
});
