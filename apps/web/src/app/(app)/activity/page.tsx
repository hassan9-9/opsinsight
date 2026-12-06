"use client";

import { Suspense } from "react";

import { LoadingState } from "@/components/shared";
import { ActivityPage } from "@/features/audit/activity-page";

export default function ActivityRoute() {
  return (
    <Suspense fallback={<LoadingState label="Loading activity…" />}>
      <ActivityPage />
    </Suspense>
  );
}
