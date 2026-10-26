import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";

import { AppException } from "../errors/app.exception";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";
import { PrismaService } from "../../prisma/prisma.service";
import type { AuthenticatedUser } from "./authenticated-user";

type AccessTokenPayload = {
  sub?: unknown;
  role?: unknown;
};

const UNAUTHORIZED = "Authentication required";

/**
 * Global default-deny guard. A route is reachable without a token only when it is marked @Public().
 * The database row is loaded on every request so a deactivated user loses access before the JWT expires.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      user?: AuthenticatedUser;
    }>();
    const token = bearerToken(request.headers.authorization);
    if (!token) throw AppException.unauthorized(UNAUTHORIZED);

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw AppException.unauthorized(UNAUTHORIZED);
    }
    if (typeof payload.sub !== "string") throw AppException.unauthorized(UNAUTHORIZED);

    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null, isActive: true },
      select: { id: true, email: true, role: true, isActive: true },
    });
    if (!user) throw AppException.unauthorized(UNAUTHORIZED);

    request.user = { id: user.id, email: user.email, role: user.role, isActive: true };
    return true;
  }
}

function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) return null;
  return token;
}
