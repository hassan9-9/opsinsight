import type { ReactNode } from "react";

import { AskLayout } from "@/features/chat/ask-layout";

export default function AskRouteLayout({ children }: { children: ReactNode }) {
  return <AskLayout>{children}</AskLayout>;
}
