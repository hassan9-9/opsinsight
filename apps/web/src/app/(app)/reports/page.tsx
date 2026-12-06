import type { Metadata } from "next";

import { ReportsListPage } from "@/features/reports/reports-list-page";

export const metadata: Metadata = {
  title: "Reports · OpsInsight",
};

export default function ReportsPage() {
  return <ReportsListPage />;
}
