import { EmptyState } from "@/components/shared";

export default function AskIndexPage() {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <EmptyState
        title="Select a thread"
        description="Choose a conversation on the left, or create a new thread."
      />
    </div>
  );
}
