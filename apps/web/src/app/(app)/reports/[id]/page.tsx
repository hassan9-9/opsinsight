import type { Metadata } from "next";

import { ReportDetailPage } from "@/features/reports/report-detail-page";

type ReportDetailRouteProps = {
  params: Promise<{ id: string }>;
};

export const metadata: Metadata = {
  title: "Report · OpsInsight",
};

export default async function ReportDetailRoute({ params }: ReportDetailRouteProps) {
  const { id } = await params;
  return <ReportDetailPage reportId={id} />;
}
