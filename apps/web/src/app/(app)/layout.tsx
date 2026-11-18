"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import { LoadingState } from "@/components/shared";
import { useAuth } from "@/features/auth/auth-provider";
import { AppShell } from "@/features/shell/app-shell";

/**
 * Authenticated route group. Waits for AuthProvider restore, then either
 * redirects to /login or renders the app shell (ADR-0028).
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "anonymous") {
      const next = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${next}`);
    }
  }, [pathname, router, status]);

  if (status === "loading") {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center">
        <LoadingState label="Restoring session…" />
      </div>
    );
  }

  if (status !== "authenticated") {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center">
        <LoadingState label="Redirecting to sign in…" />
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
