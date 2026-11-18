import { EmptyState, PageHeader } from "@/components/shared";

export default function ReportsPlaceholderPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Reports" description="Weekly reports arrive in P7c." />
      <EmptyState
        title="Coming in P7c"
        description="Generate, poll, and download weekly management reports here."
      />
    </div>
  );
}
