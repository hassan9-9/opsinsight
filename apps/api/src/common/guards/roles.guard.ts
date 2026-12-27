import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import type { UserRole } from "@opsinsight/shared";

import { AppException } from "../errors/app.exception";
import { ROLES_KEY } from "../decorators/roles.decorator";
import type { AuthenticatedUser } from "./authenticated-user";

/**
 * Enforces @Roles() when a route declares it. A route with no @Roles() stays open to every
 * authenticated user; unauthenticated access is already rejected by JwtAuthGuard.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const role = request.user?.role;
    if (!role || !roles.includes(role)) {
      throw AppException.forbidden();
    }
    return true;
  }
}
