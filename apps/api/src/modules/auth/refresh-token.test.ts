import { describe, expect, it } from "vitest";

import {
  generateOpaqueToken,
  hashRefreshToken,
  planRefresh,
  type StoredRefreshToken,
} from "./refresh-token";

const now = new Date("2026-06-01T00:00:00.000Z");

function row(overrides: Partial<StoredRefreshToken> = {}): StoredRefreshToken {
  return {
    id: "token-1",
    userId: "user-1",
    expiresAt: new Date("2026-07-01T00:00:00.000Z"),
    revokedAt: null,
    ...overrides,
  };
}

describe("refresh token hashing", () => {
  it("stores a stable sha256 hex digest and not the raw token", () => {
    const raw = "opaque-token-value";
    const hash = hashRefreshToken(raw);
    expect(hash).toHaveLength(64);
    expect(hash).toBe(hashRefreshToken(raw));
    expect(hash).not.toContain(raw);
    expect(hashRefreshToken("other")).not.toBe(hash);
  });

  it("generates distinct opaque tokens", () => {
    const first = generateOpaqueToken();
    const second = generateOpaqueToken();
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect(first).not.toBe(second);
  });
});

describe("refresh token rotation plan", () => {
  it("rotates a live token by revoking that row", () => {
    expect(planRefresh(row(), now)).toEqual({
      type: "rotate",
      revokeId: "token-1",
      userId: "user-1",
    });
  });

  it("rejects an unknown token without treating it as reuse", () => {
    expect(planRefresh(null, now)).toEqual({ type: "reject" });
  });

  it("rejects an expired token without revoking the rest of the session family", () => {
    expect(planRefresh(row({ expiresAt: new Date("2026-05-01T00:00:00.000Z") }), now)).toEqual({
      type: "reject",
    });
  });

  it("treats a revoked token as reuse and names the user whose live tokens must die", () => {
    expect(planRefresh(row({ revokedAt: new Date("2026-05-15T00:00:00.000Z") }), now)).toEqual({
      type: "reject",
      revokeUserId: "user-1",
    });
  });
});
