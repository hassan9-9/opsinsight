"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  createUserRequestSchema,
  type CreateUserRequest,
  type TemporaryPasswordResponse,
  type UserResponse,
} from "@opsinsight/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { DataTable, EmptyState, PageHeader, type DataTableColumn } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/features/auth/auth-provider";
import { isApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

import { createUser, deactivateUser, fetchUsers, resetUserPassword } from "./api";

export function UsersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [oneTimePassword, setOneTimePassword] = useState<TemporaryPasswordResponse | null>(null);

  const listQuery = useQuery({
    queryKey: queryKeys.users.list(),
    queryFn: fetchUsers,
    enabled: user?.role === "ADMIN",
  });

  const deactivateMutation = useMutation({
    mutationFn: deactivateUser,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      toast.success("User deactivated");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Deactivate failed");
    },
  });

  const resetMutation = useMutation({
    mutationFn: resetUserPassword,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      setOneTimePassword(result);
      toast.success("Temporary password issued");
    },
    onError: (error) => {
      toast.error(isApiError(error) ? error.message : "Reset failed");
    },
  });

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title="Users" description="Admin only." />
        <EmptyState
          title="Admin access required"
          description="Sign in as an ADMIN to manage users."
        />
      </div>
    );
  }

  const columns: DataTableColumn<UserResponse>[] = [
    { id: "email", header: "Email", cell: (row) => row.email },
    { id: "role", header: "Role", cell: (row) => row.role },
    {
      id: "active",
      header: "Active",
      cell: (row) => (row.isActive ? "Yes" : "No"),
    },
    {
      id: "actions",
      header: "Actions",
      cell: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!row.isActive || row.id === user.id || deactivateMutation.isPending}
            onClick={() => {
              if (window.confirm(`Deactivate ${row.email}?`)) {
                deactivateMutation.mutate(row.id);
              }
            }}
          >
            Deactivate
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={resetMutation.isPending}
            onClick={() => {
              if (window.confirm(`Reset password for ${row.email}?`)) {
                resetMutation.mutate(row.id);
              }
            }}
          >
            Reset password
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Users"
        description="Create viewers and admins. Temporary passwords are shown once."
        actions={
          <Button type="button" onClick={() => setCreateOpen(true)}>
            Create user
          </Button>
        }
      />

      {oneTimePassword ? (
        <OneTimePasswordBanner
          result={oneTimePassword}
          onDismiss={() => setOneTimePassword(null)}
        />
      ) : null}

      <DataTable
        columns={columns}
        rows={listQuery.data ?? []}
        getRowId={(row) => row.id}
        loading={listQuery.isLoading}
        error={
          listQuery.isError
            ? {
                message: isApiError(listQuery.error)
                  ? listQuery.error.message
                  : "Could not load users",
              }
            : null
        }
        emptyTitle="No users"
        onRetry={() => void listQuery.refetch()}
      />

      <CreateUserDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(result) => {
          setOneTimePassword(result);
          void queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
        }}
      />
    </div>
  );
}

function OneTimePasswordBanner({
  result,
  onDismiss,
}: {
  result: TemporaryPasswordResponse;
  onDismiss: () => void;
}) {
  return (
    <div
      className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
      role="status"
      data-testid="temporary-password"
    >
      <p className="font-medium">
        Temporary password for {result.email} — copy it now; it will not be shown again.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded bg-white px-2 py-1 font-mono text-sm">
          {result.temporaryPassword}
        </code>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            void navigator.clipboard.writeText(result.temporaryPassword);
            toast.success("Copied");
          }}
        >
          Copy
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
    </div>
  );
}

function CreateUserDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (result: TemporaryPasswordResponse) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<CreateUserRequest>({
    resolver: zodResolver(createUserRequestSchema),
    defaultValues: { email: "", role: "VIEWER" },
  });

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    if (open) {
      reset({ email: "", role: "VIEWER" });
      if (typeof node.showModal === "function" && !node.open) {
        node.showModal();
      }
      titleRef.current?.focus();
    } else if (typeof node.close === "function" && node.open) {
      node.close();
    }
  }, [open, reset]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      open
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 m-auto flex w-[min(100%-2rem,28rem)] flex-col rounded-xl border border-border bg-background p-0 shadow-lg backdrop:bg-black/40"
      onClose={() => onOpenChange(false)}
      onClick={(event) => {
        if (event.target === dialogRef.current) onOpenChange(false);
      }}
    >
      <form
        className="space-y-4 p-4"
        onSubmit={handleSubmit(async (values) => {
          try {
            const result = await createUser(values);
            onCreated(result);
            onOpenChange(false);
          } catch (error) {
            setError("root", {
              message: isApiError(error) ? error.message : "Could not create user",
            });
          }
        })}
      >
        <h2
          id={titleId}
          ref={titleRef}
          tabIndex={-1}
          className="text-base font-semibold outline-none"
        >
          Create user
        </h2>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" {...register("email")} />
          {errors.email ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.email.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="role">Role</Label>
          <select
            id="role"
            className={cn(
              "flex h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm",
            )}
            {...register("role")}
          >
            <option value="VIEWER">VIEWER</option>
            <option value="ADMIN">ADMIN</option>
          </select>
        </div>
        {errors.root ? (
          <p className="text-sm text-destructive" role="alert">
            {errors.root.message}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating…" : "Create"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
