import { isApiSuccess, type ApiResponse, type LoginResponse } from "@opsinsight/shared";

import { ApiError } from "./errors";
import { getAccessToken, setAccessToken } from "./token";

/** Browser paths go through the Next.js rewrite to Nest (`/api/:path*` → API_URL). */
export const API_BASE = "/api/v1";

export type ApiFetchOptions = RequestInit & {
  /** Skip the 401 → refresh → retry path (used for refresh/login themselves). */
  skipAuthRefresh?: boolean;
  /** Parse and return envelope `data` (default true). Set false for raw Response. */
  parseEnvelope?: boolean;
};

type EnvelopeResult<T> = { data: T; meta?: ApiResponse<T> extends { meta?: infer M } ? M : never };

let refreshPromise: Promise<string> | null = null;

/**
 * Shared single-flight refresh. Concurrent 401 handlers await the same promise.
 * On success stores the new access token and returns it; on failure clears the token.
 */
export async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json" },
    });

    let body: ApiResponse<LoginResponse> | undefined;
    try {
      body = (await response.json()) as ApiResponse<LoginResponse>;
    } catch {
      setAccessToken(null);
      throw new ApiError({
        code: "REFRESH_FAILED",
        message: "Session refresh failed",
        status: response.status,
      });
    }

    if (!response.ok || !isApiSuccess(body)) {
      setAccessToken(null);
      const err = !isApiSuccess(body)
        ? body.error
        : { code: "REFRESH_FAILED", message: "Session refresh failed", correlationId: undefined };
      throw new ApiError({
        code: err.code,
        message: err.message,
        status: response.status,
        details: "details" in err ? err.details : undefined,
        correlationId: err.correlationId,
      });
    }

    setAccessToken(body.data.accessToken);
    return body.data.accessToken;
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

function buildHeaders(init?: RequestInit): Headers {
  const headers = new Headers(init?.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  const token = getAccessToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (init?.body && typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return headers;
}

async function parseFailure(response: Response): Promise<ApiError> {
  const correlationHeader = response.headers.get("x-request-id") ?? undefined;
  try {
    const body = (await response.json()) as ApiResponse<unknown>;
    if (!isApiSuccess(body)) {
      return new ApiError({
        code: body.error.code,
        message: body.error.message,
        status: response.status,
        details: body.error.details,
        correlationId: body.error.correlationId ?? correlationHeader,
      });
    }
  } catch {
    // fall through
  }
  return new ApiError({
    code: "HTTP_ERROR",
    message: response.statusText || `Request failed with status ${response.status}`,
    status: response.status,
    correlationId: correlationHeader,
  });
}

/**
 * Fetch wrapper: same-origin `/api/v1/*`, envelope parse, Bearer from memory,
 * one shared refresh on 401 then a single retry.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { skipAuthRefresh = false, parseEnvelope = true, ...init } = options;
  const url = path.startsWith("http")
    ? path
    : `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;

  const doFetch = async (): Promise<Response> =>
    fetch(url, {
      ...init,
      credentials: init.credentials ?? "include",
      headers: buildHeaders(init),
    });

  let response = await doFetch();

  if (response.status === 401 && !skipAuthRefresh) {
    try {
      await refreshAccessToken();
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError({
        code: "UNAUTHORIZED",
        message: "Session expired",
        status: 401,
      });
    }
    response = await doFetch();
  }

  if (!parseEnvelope) {
    if (!response.ok) {
      throw await parseFailure(response);
    }
    return response as unknown as T;
  }

  let body: ApiResponse<T>;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError({
      code: "INVALID_RESPONSE",
      message: "Response was not valid JSON",
      status: response.status,
      correlationId: response.headers.get("x-request-id") ?? undefined,
    });
  }

  if (!response.ok || !isApiSuccess(body)) {
    if (!isApiSuccess(body)) {
      throw new ApiError({
        code: body.error.code,
        message: body.error.message,
        status: response.status,
        details: body.error.details,
        correlationId: body.error.correlationId,
      });
    }
    throw await parseFailure(response);
  }

  return body.data;
}

/** Like apiFetch but also returns envelope meta (pagination). */
export async function apiFetchWithMeta<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<EnvelopeResult<T>> {
  const { skipAuthRefresh = false, ...init } = options;
  const url = path.startsWith("http")
    ? path
    : `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;

  const doFetch = async (): Promise<Response> =>
    fetch(url, {
      ...init,
      credentials: init.credentials ?? "include",
      headers: buildHeaders(init),
    });

  let response = await doFetch();

  if (response.status === 401 && !skipAuthRefresh) {
    await refreshAccessToken();
    response = await doFetch();
  }

  let body: ApiResponse<T>;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError({
      code: "INVALID_RESPONSE",
      message: "Response was not valid JSON",
      status: response.status,
      correlationId: response.headers.get("x-request-id") ?? undefined,
    });
  }

  if (!response.ok || !isApiSuccess(body)) {
    if (!isApiSuccess(body)) {
      throw new ApiError({
        code: body.error.code,
        message: body.error.message,
        status: response.status,
        details: body.error.details,
        correlationId: body.error.correlationId,
      });
    }
    throw new ApiError({
      code: "HTTP_ERROR",
      message: response.statusText || `Request failed with status ${response.status}`,
      status: response.status,
    });
  }

  return { data: body.data, meta: body.meta as EnvelopeResult<T>["meta"] };
}

/** Reset shared refresh state between tests. */
export function resetRefreshStateForTests(): void {
  refreshPromise = null;
}
