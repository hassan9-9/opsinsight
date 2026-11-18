import type { LoginRequest, LoginResponse, UserResponse } from "@opsinsight/shared";

import { apiFetch, setAccessToken } from "@/lib/api";

export async function loginRequest(body: LoginRequest): Promise<LoginResponse> {
  const data = await apiFetch<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(body),
    skipAuthRefresh: true,
  });
  setAccessToken(data.accessToken);
  return data;
}

export async function logoutRequest(): Promise<void> {
  try {
    await apiFetch<{ loggedOut: true }>("/auth/logout", {
      method: "POST",
      skipAuthRefresh: true,
    });
  } finally {
    setAccessToken(null);
  }
}

export async function fetchMe(): Promise<UserResponse> {
  return apiFetch<UserResponse>("/auth/me");
}

/** Restore session: rotate refresh cookie, then load /auth/me with the new access token. */
export async function restoreSession(): Promise<LoginResponse> {
  const refreshed = await apiFetch<LoginResponse>("/auth/refresh", {
    method: "POST",
    skipAuthRefresh: true,
  });
  setAccessToken(refreshed.accessToken);
  const user = await fetchMe();
  return { accessToken: refreshed.accessToken, user };
}
