import { DatasetDetailPage } from "@/features/datasets/dataset-detail-page";

type DataDetailRouteProps = {
  params: Promise<{ id: string }>;
};

export default async function DataDetailRoute({ params }: DataDetailRouteProps) {
  const { id } = await params;
  return <DatasetDetailPage datasetId={id} />;
}
