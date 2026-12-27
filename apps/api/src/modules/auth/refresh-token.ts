import { createHash, randomBytes } from "node:crypto";

/** Cookie name and path. The path limits the cookie to the auth routes (ADR-0010). */
export const REFRESH_COOKIE_NAME = "refresh_token";
export const REFRESH_COOKIE_PATH = "/api/v1/auth";

export type StoredRefreshToken = {
  id: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
};

export type RefreshPlan =
  { type: "rotate"; revokeId: string; userId: string } | { type: "reject"; revokeUserId?: string };

/** Opaque random token. This is what the cookie holds. It is not a JWT. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hex stored in RefreshToken.tokenHash. The raw token is never written. */
export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Decide what a presented refresh token should do.
 * A revoked token is reuse: the caller's other live tokens must be revoked.
 * An expired or unknown token is a plain rejection.
 */
export function planRefresh(row: StoredRefreshToken | null, now: Date): RefreshPlan {
  if (!row) return { type: "reject" };
  if (row.revokedAt) return { type: "reject", revokeUserId: row.userId };
  if (row.expiresAt.getTime() <= now.getTime()) return { type: "reject" };
  return { type: "rotate", revokeId: row.id, userId: row.userId };
}
