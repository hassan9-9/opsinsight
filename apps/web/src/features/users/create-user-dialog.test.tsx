/** @vitest-environment jsdom */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { TemporaryPasswordResponse, UserResponse } from "@opsinsight/shared";

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({
    user: {
      id: "11111111-1111-4111-8111-111111111111",
      email: "admin@example.com",
      role: "ADMIN",
      isActive: true,
    },
    status: "authenticated",
    accessToken: "tok",
    signIn: vi.fn(),
    signOut: vi.fn(),
    restore: vi.fn(),
  }),
}));

const created: TemporaryPasswordResponse = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "viewer@example.com",
  role: "VIEWER",
  isActive: true,
  temporaryPassword: "TempPass-Once",
};

vi.mock("./api", () => ({
  fetchUsers: vi.fn(async (): Promise<UserResponse[]> => []),
  createUser: vi.fn(async () => created),
  deactivateUser: vi.fn(),
  resetUserPassword: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("UsersPage temporary password", () => {
  it("shows the temporary password once after create", async () => {
    const { UsersPage } = await import("./users-page");
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <UsersPage />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Create user" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Create user" })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "viewer@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(screen.getByTestId("temporary-password").textContent).toContain("TempPass-Once");
    });
    expect(screen.getByTestId("temporary-password").textContent).toContain(
      "will not be shown again",
    );
  });
});
