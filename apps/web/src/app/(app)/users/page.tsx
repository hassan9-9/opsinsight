import type { Metadata } from "next";

import { UsersPage } from "@/features/users/users-page";

export const metadata: Metadata = {
  title: "Users · OpsInsight",
};

export default function UsersRoute() {
  return <UsersPage />;
}
