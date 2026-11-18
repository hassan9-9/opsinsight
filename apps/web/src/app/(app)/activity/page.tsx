"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { EmptyState, PageHeader } from "@/components/shared";
import { useAuth } from "@/features/auth/auth-provider";

export default function ActivityPlaceholderPage() {
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user && user.role !== "ADMIN") {
      router.replace("/");
    }
  }, [router, user]);

  if (!user || user.role !== "ADMIN") {
    return null;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Activity" description="Audit and usage views arrive in P7c." />
      <EmptyState
        title="Coming in P7c"
        description="Tool-call and LLM audit tables, plus daily usage, will live here."
      />
    </div>
  );
}
