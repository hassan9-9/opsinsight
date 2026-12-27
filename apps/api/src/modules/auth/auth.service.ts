import { Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { LoginResponse, UserResponse } from "@opsinsight/shared";
import type { Response } from "express";

import { AppException } from "../../common/errors/app.exception";
import type { AuthenticatedUser } from "../../common/guards/authenticated-user";
import { AppConfigService } from "../../config/config.service";
import { PrismaService } from "../../prisma/prisma.service";
import { hashPassword, normalizeEmail, verifyPassword } from "./password";
import {
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
  generateOpaqueToken,
  hashRefreshToken,
  planRefresh,
} from "./refresh-token";

const INVALID_LOGIN = "Invalid email or password";
const INVALID_SESSION = "Invalid session";

type PublicUser = {
  id: string;
  email: string;
  role: "ADMIN" | "VIEWER";
  isActive: boolean;
};

/**
 * Login, refresh rotation, and logout. The raw refresh token exists only in the cookie.
 * The database stores its SHA-256 hash.
 */
@Injectable()
export class AuthService {
  private dummyHash: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  async login(email: string, password: string, res: Response): Promise<LoginResponse> {
    const user = await this.prisma.user.findFirst({
      where: { email: normalizeEmail(email), deletedAt: null },
    });
    const passwordHash = user?.passwordHash ?? (await this.dummyPasswordHash());
    const matches = await verifyPassword(password, passwordHash);
    if (!user || !user.isActive || !matches) {
      throw AppException.unauthorized(INVALID_LOGIN);
    }
    return this.startSession(user, res);
  }

  async refresh(rawToken: string | undefined, res: Response): Promise<LoginResponse> {
    if (!rawToken) {
      this.clearRefreshCookie(res);
      throw AppException.unauthorized(INVALID_SESSION);
    }

    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashRefreshToken(rawToken) },
    });
    const plan = planRefresh(row, new Date());
    if (plan.type === "reject") {
      if (plan.revokeUserId) await this.revokeLiveTokens(plan.revokeUserId);
      this.clearRefreshCookie(res);
      throw AppException.unauthorized(INVALID_SESSION);
    }

    const user = await this.prisma.user.findFirst({
      where: { id: plan.userId, deletedAt: null, isActive: true },
    });
    if (!user) {
      await this.revokeLiveTokens(plan.userId);
      this.clearRefreshCookie(res);
      throw AppException.unauthorized(INVALID_SESSION);
    }

    const nextToken = generateOpaqueToken();
    const now = new Date();
    const outcome = await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshToken.updateMany({
        where: { id: plan.revokeId, revokedAt: null },
        data: { revokedAt: now },
      });
      if (revoked.count !== 1) {
        await tx.refreshToken.updateMany({
          where: { userId: plan.userId, revokedAt: null },
          data: { revokedAt: now },
        });
        return "reuse" as const;
      }
      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: hashRefreshToken(nextToken),
          expiresAt: this.refreshExpiry(now),
        },
      });
      return "rotated" as const;
    });

    if (outcome === "reuse") {
      this.clearRefreshCookie(res);
      throw AppException.unauthorized(INVALID_SESSION);
    }

    this.setRefreshCookie(res, nextToken);
    return { accessToken: await this.signAccessToken(user), user: toUserResponse(user) };
  }

  async logout(rawToken: string | undefined, res: Response): Promise<{ loggedOut: true }> {
    if (rawToken) {
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash: hashRefreshToken(rawToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    this.clearRefreshCookie(res);
    return { loggedOut: true };
  }

  me(user: AuthenticatedUser): UserResponse {
    return toUserResponse(user);
  }

  /** Ends every live session for the user. Used after deactivate and password reset. */
  async revokeLiveTokens(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async hashNewPassword(plain: string): Promise<string> {
    return hashPassword(plain);
  }

  private async startSession(user: PublicUser, res: Response): Promise<LoginResponse> {
    const raw = generateOpaqueToken();
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashRefreshToken(raw),
        expiresAt: this.refreshExpiry(new Date()),
      },
    });
    this.setRefreshCookie(res, raw);
    return { accessToken: await this.signAccessToken(user), user: toUserResponse(user) };
  }

  private signAccessToken(user: { id: string; role: "ADMIN" | "VIEWER" }): Promise<string> {
    return this.jwt.signAsync({ sub: user.id, role: user.role });
  }

  private refreshExpiry(now: Date): Date {
    const days = this.config.get("REFRESH_TTL_DAYS");
    return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  }

  private setRefreshCookie(res: Response, token: string): void {
    const days = this.config.get("REFRESH_TTL_DAYS");
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.config.get("COOKIE_SECURE"),
      path: REFRESH_COOKIE_PATH,
      maxAge: days * 24 * 60 * 60 * 1000,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.config.get("COOKIE_SECURE"),
      path: REFRESH_COOKIE_PATH,
    });
  }

  /** Keeps a missing-user login on the same bcrypt cost as a real compare. */
  private dummyPasswordHash(): Promise<string> {
    this.dummyHash ??= hashPassword("not-a-real-password");
    return this.dummyHash;
  }
}

export function toUserResponse(user: PublicUser): UserResponse {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
  };
}
