import type { UserRole } from "@opsinsight/shared";

/** The user attached to the request after the access token and the database row both check out. */
export type AuthenticatedUser = {
  id: string;
  email: string;
  role: UserRole;
  isActive: true;
};
