import type { UserRole } from "@opsinsight/shared";

export type DeactivateRefusal = "SELF" | "LAST_ADMIN" | "ALREADY_INACTIVE";

/**
 * Whether an admin may deactivate this user.
 * Self-deactivation is refused first. The last active admin cannot be deactivated by anyone.
 */
export function refuseDeactivate(input: {
  actorId: string;
  targetId: string;
  targetRole: UserRole;
  targetIsActive: boolean;
  activeAdminCount: number;
}): DeactivateRefusal | null {
  if (!input.targetIsActive) return "ALREADY_INACTIVE";
  if (input.actorId === input.targetId) return "SELF";
  if (input.targetRole === "ADMIN" && input.activeAdminCount <= 1) return "LAST_ADMIN";
  return null;
}
