/**
 * In-memory access token only (ADR-0017 / P7a). Never written to localStorage or cookies.
 * The refresh token lives in an httpOnly cookie scoped to /api/v1/auth.
 */

let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}
