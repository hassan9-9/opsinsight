import { ThreadView } from "@/features/chat/thread-view";

type AskThreadRouteProps = {
  params: Promise<{ threadId: string }>;
};

export default async function AskThreadRoute({ params }: AskThreadRouteProps) {
  const { threadId } = await params;
  return <ThreadView threadId={threadId} />;
}
