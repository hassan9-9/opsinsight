import type {
  CreateUserRequest,
  TemporaryPasswordResponse,
  UserResponse,
} from "@opsinsight/shared";

import { apiFetch } from "@/lib/api";

export async function fetchUsers(): Promise<UserResponse[]> {
  return apiFetch<UserResponse[]>("/users");
}

export async function createUser(body: CreateUserRequest): Promise<TemporaryPasswordResponse> {
  return apiFetch<TemporaryPasswordResponse>("/users", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function deactivateUser(id: string): Promise<UserResponse> {
  return apiFetch<UserResponse>(`/users/${id}/deactivate`, { method: "POST" });
}

export async function resetUserPassword(id: string): Promise<TemporaryPasswordResponse> {
  return apiFetch<TemporaryPasswordResponse>(`/users/${id}/reset-password`, {
    method: "POST",
  });
}
