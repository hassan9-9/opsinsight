import { randomBytes } from "node:crypto";

import { compare, hash } from "bcrypt";

/** Same cost the demo seed uses. Twelve rounds is the project default for password hashes. */
export const BCRYPT_ROUNDS = 12;

export function hashPassword(plain: string): Promise<string> {
  return hash(plain, BCRYPT_ROUNDS);
}

export function verifyPassword(plain: string, passwordHash: string): Promise<boolean> {
  return compare(plain, passwordHash);
}

/** Shown once on create and on admin password reset. Not a JWT and not stored in the clear. */
export function generateTemporaryPassword(): string {
  return randomBytes(18).toString("base64url");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
