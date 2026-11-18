import { EmptyState, PageHeader } from "@/components/shared";

export default function DataPlaceholderPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Data" description="Datasets and CSV import arrive in P7b." />
      <EmptyState
        title="Coming in P7b"
        description="Dataset list, upload, and import status will live here."
      />
    </div>
  );
}
