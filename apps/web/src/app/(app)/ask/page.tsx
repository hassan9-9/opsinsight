import { EmptyState, PageHeader } from "@/components/shared";

export default function AskPlaceholderPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Ask" description="Chat with tool-backed answers arrives in P7b." />
      <EmptyState
        title="Coming in P7b"
        description="Threads, streaming answers, tables, and charts will live here."
      />
    </div>
  );
}
