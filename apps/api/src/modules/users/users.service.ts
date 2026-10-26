import { Injectable } from "@nestjs/common";
import type { TemporaryPasswordResponse, UserResponse } from "@opsinsight/shared";

import { AppException } from "../../common/errors/app.exception";
import { PrismaService } from "../../prisma/prisma.service";
import { AuthService, toUserResponse } from "../auth/auth.service";
import { generateTemporaryPassword, normalizeEmail } from "../auth/password";
import { refuseDeactivate } from "./deactivate";

const userSelect = { id: true, email: true, role: true, isActive: true } as const;

/**
 * Admin user management. passwordHash is selected only inside this service and never returned.
 * Soft delete (deletedAt) is not exposed.
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async list(): Promise<UserResponse[]> {
    const users = await this.prisma.user.findMany({
      where: { deletedAt: null },
      select: userSelect,
      orderBy: { email: "asc" },
    });
    return users.map(toUserResponse);
  }

  async create(email: string, role: "ADMIN" | "VIEWER"): Promise<TemporaryPasswordResponse> {
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await this.auth.hashNewPassword(temporaryPassword);
    try {
      const user = await this.prisma.user.create({
        data: { email: normalizeEmail(email), role, passwordHash },
        select: userSelect,
      });
      return { ...toUserResponse(user), temporaryPassword };
    } catch (error) {
      if (isUniqueEmail(error)) {
        throw AppException.conflict("Email is already in use");
      }
      throw error;
    }
  }

  async deactivate(actorId: string, targetId: string): Promise<UserResponse> {
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "app"."User"
        WHERE role = 'ADMIN'::"app"."UserRole"
          AND "isActive" = true
          AND "deletedAt" IS NULL
        FOR UPDATE
      `;
      const target = await tx.user.findFirst({
        where: { id: targetId, deletedAt: null },
        select: userSelect,
      });
      if (!target) return { kind: "missing" as const };

      const activeAdminCount = await tx.user.count({
        where: { role: "ADMIN", isActive: true, deletedAt: null },
      });
      const refusal = refuseDeactivate({
        actorId,
        targetId: target.id,
        targetRole: target.role,
        targetIsActive: target.isActive,
        activeAdminCount,
      });
      if (refusal === "SELF") {
        return { kind: "self" as const };
      }
      if (refusal === "LAST_ADMIN") {
        return { kind: "last-admin" as const };
      }
      if (refusal === "ALREADY_INACTIVE") {
        return { kind: "inactive" as const };
      }

      const user = await tx.user.update({
        where: { id: target.id },
        data: { isActive: false },
        select: userSelect,
      });
      return { kind: "ok" as const, user };
    });

    if (updated.kind === "missing") throw AppException.notFound("User", targetId);
    if (updated.kind === "self") {
      throw AppException.conflict("You cannot deactivate your own account");
    }
    if (updated.kind === "last-admin") {
      throw AppException.conflict("The last active admin cannot be deactivated");
    }
    if (updated.kind === "inactive") {
      throw AppException.conflict("User is already inactive");
    }

    await this.auth.revokeLiveTokens(updated.user.id);
    return toUserResponse(updated.user);
  }

  async resetPassword(targetId: string): Promise<TemporaryPasswordResponse> {
    const existing = await this.prisma.user.findFirst({
      where: { id: targetId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw AppException.notFound("User", targetId);

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await this.auth.hashNewPassword(temporaryPassword);
    const user = await this.prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash },
      select: userSelect,
    });
    await this.auth.revokeLiveTokens(user.id);
    return { ...toUserResponse(user), temporaryPassword };
  }
}

function isUniqueEmail(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}
