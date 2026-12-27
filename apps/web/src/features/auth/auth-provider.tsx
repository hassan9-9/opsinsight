"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { LoginRequest, UserResponse } from "@opsinsight/shared";

import { ApiError, getAccessToken, setAccessToken } from "@/lib/api";

import { fetchMe, loginRequest, logoutRequest, restoreSession } from "./api";

export type AuthStatus = "loading" | "authenticated" | "anonymous";

export type AuthContextValue = {
  status: AuthStatus;
  user: UserResponse | null;
  accessToken: string | null;
  signIn: (credentials: LoginRequest) => Promise<void>;
  signOut: () => Promise<void>;
  /** Re-run refresh + /auth/me (used by tests and rare recovery paths). */
  restore: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthProviderProps = {
  children: ReactNode;
  /** Inject restore for unit tests. Defaults to refresh-then-me. */
  restoreFn?: () => Promise<{ accessToken: string; user: UserResponse }>;
};

export function AuthProvider({ children, restoreFn = restoreSession }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<UserResponse | null>(null);
  const [accessToken, setTokenState] = useState<string | null>(null);

  const applySession = useCallback((token: string, nextUser: UserResponse) => {
    setAccessToken(token);
    setTokenState(token);
    setUser(nextUser);
    setStatus("authenticated");
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setTokenState(null);
    setUser(null);
    setStatus("anonymous");
  }, []);

  const restore = useCallback(async () => {
    try {
      const session = await restoreFn();
      applySession(session.accessToken, session.user);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        clearSession();
        return;
      }
      // Network / unexpected: treat as signed out so the login page is reachable.
      clearSession();
    }
  }, [applySession, clearSession, restoreFn]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const session = await restoreFn();
        if (!cancelled) {
          applySession(session.accessToken, session.user);
        }
      } catch {
        if (!cancelled) {
          clearSession();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession, restoreFn]);

  const signIn = useCallback(
    async (credentials: LoginRequest) => {
      const session = await loginRequest(credentials);
      applySession(session.accessToken, session.user);
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      accessToken: accessToken ?? getAccessToken(),
      signIn,
      signOut,
      restore,
    }),
    [accessToken, restore, signIn, signOut, status, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}

/** Optional helper when a caller already holds a token and only needs /me. */
export async function loadCurrentUser(): Promise<UserResponse> {
  return fetchMe();
}
