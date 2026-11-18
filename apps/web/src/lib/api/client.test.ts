import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiFetch, refreshAccessToken, resetRefreshStateForTests } from "./client";
import { ApiError } from "./errors";
import { getAccessToken, setAccessToken } from "./token";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "x-request-id": "corr-1" },
  });
}

describe("apiFetch envelope parsing", () => {
  beforeEach(() => {
    setAccessToken(null);
    resetRefreshStateForTests();
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setAccessToken(null);
    resetRefreshStateForTests();
  });

  it("returns data from a success envelope and attaches the Bearer token", async () => {
    setAccessToken("tok-1");
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: { ok: true } }));

    const data = await apiFetch<{ ok: boolean }>("/health");

    expect(data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledOnce();
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBe("Bearer tok-1");
    expect(init.credentials).toBe("include");
  });

  it("throws ApiError from a failure envelope", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: "Missing",
            correlationId: "c-9",
            details: { id: "x" },
          },
        },
        404,
      ),
    );

    await expect(apiFetch("/missing")).rejects.toMatchObject({
      name: "ApiError",
      code: "NOT_FOUND",
      message: "Missing",
      status: 404,
      correlationId: "c-9",
      details: { id: "x" },
    } satisfies Partial<ApiError>);
  });
});

describe("apiFetch 401 refresh-once", () => {
  beforeEach(() => {
    setAccessToken("expired");
    resetRefreshStateForTests();
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setAccessToken(null);
    resetRefreshStateForTests();
  });

  it("refreshes once then retries the original request", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          {
            success: false,
            error: { code: "UNAUTHORIZED", message: "Expired", correlationId: "a" },
          },
          401,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          data: {
            accessToken: "fresh",
            user: { id: "u1", email: "a@b.c", role: "ADMIN", isActive: true },
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { value: 42 } }));

    const data = await apiFetch<{ value: number }>("/datasets/active");

    expect(data).toEqual({ value: 42 });
    expect(getAccessToken()).toBe("fresh");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain("/auth/refresh");
  });

  it("shares one refresh promise across concurrent 401s", async () => {
    const fetchMock = vi.mocked(fetch);
    let refreshCalls = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/auth/refresh")) {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return jsonResponse({
          success: true,
          data: {
            accessToken: "shared",
            user: { id: "u1", email: "a@b.c", role: "VIEWER", isActive: true },
          },
        });
      }
      if (getAccessToken() === "expired") {
        return jsonResponse(
          {
            success: false,
            error: { code: "UNAUTHORIZED", message: "Expired", correlationId: "a" },
          },
          401,
        );
      }
      return jsonResponse({ success: true, data: { url } });
    });

    const [a, b] = await Promise.all([
      apiFetch<{ url: string }>("/one"),
      apiFetch<{ url: string }>("/two"),
    ]);

    expect(refreshCalls).toBe(1);
    expect(getAccessToken()).toBe("shared");
    expect(a.url).toContain("/one");
    expect(b.url).toContain("/two");
  });

  it("does not loop when skipAuthRefresh is set", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          success: false,
          error: { code: "UNAUTHORIZED", message: "No cookie", correlationId: "z" },
        },
        401,
      ),
    );

    await expect(
      apiFetch("/auth/refresh", { method: "POST", skipAuthRefresh: true }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("refreshAccessToken", () => {
  beforeEach(() => {
    setAccessToken(null);
    resetRefreshStateForTests();
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetRefreshStateForTests();
  });

  it("clears the token when refresh fails", async () => {
    setAccessToken("stale");
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(
        { success: false, error: { code: "UNAUTHORIZED", message: "Gone", correlationId: "g" } },
        401,
      ),
    );

    await expect(refreshAccessToken()).rejects.toBeInstanceOf(ApiError);
    expect(getAccessToken()).toBeNull();
  });
});
