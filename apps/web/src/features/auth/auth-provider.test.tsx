/** @vitest-environment jsdom */

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { UserResponse } from "@opsinsight/shared";

import { ApiError, getAccessToken, setAccessToken } from "@/lib/api";

import { AuthProvider, useAuth } from "./auth-provider";

const admin: UserResponse = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "admin@example.com",
  role: "ADMIN",
  isActive: true,
};

function Probe() {
  const { status, user } = useAuth();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="email">{user?.email ?? ""}</span>
    </div>
  );
}

describe("AuthProvider restore", () => {
  afterEach(() => {
    cleanup();
    setAccessToken(null);
  });

  it("restores an authenticated session via refresh then me", async () => {
    setAccessToken(null);
    const restoreFn = vi.fn(async () => ({
      accessToken: "access-1",
      user: admin,
    }));

    render(
      <AuthProvider restoreFn={restoreFn}>
        <Probe />
      </AuthProvider>,
    );

    expect(screen.getByTestId("status").textContent).toBe("loading");

    await waitFor(() => {
      expect(screen.getByTestId("status").textContent).toBe("authenticated");
    });

    expect(restoreFn).toHaveBeenCalledOnce();
    expect(screen.getByTestId("email").textContent).toBe(admin.email);
    expect(getAccessToken()).toBe("access-1");
  });

  it("becomes anonymous when restore fails with 401", async () => {
    setAccessToken("stale");
    const restoreFn = vi.fn(async () => {
      throw new ApiError({ code: "UNAUTHORIZED", message: "expired", status: 401 });
    });

    render(
      <AuthProvider restoreFn={restoreFn}>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("status").textContent).toBe("anonymous");
    });
    expect(getAccessToken()).toBeNull();
    expect(restoreFn).toHaveBeenCalledOnce();
  });
});
