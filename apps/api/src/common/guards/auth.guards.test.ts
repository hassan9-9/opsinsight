import { Controller, Get } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { ExecutionContext } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

import { AppException } from "../errors/app.exception";
import { Public } from "../decorators/public.decorator";
import { Roles } from "../decorators/roles.decorator";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { RolesGuard } from "./roles.guard";

@Controller("probe")
class ProbeController {
  @Public()
  @Get("open")
  open(): { ok: true } {
    return { ok: true };
  }

  @Get("closed")
  closed(): { ok: true } {
    return { ok: true };
  }

  @Roles("ADMIN")
  @Get("admin")
  admin(): { ok: true } {
    return { ok: true };
  }
}

function httpContext(
  method: keyof ProbeController,
  authorization?: string,
  role?: "ADMIN" | "VIEWER",
): ExecutionContext {
  return {
    // Reflector reads metadata off the original method. Binding it would hide @Public() and @Roles().
    // eslint-disable-next-line @typescript-eslint/unbound-method -- metadata lives on the unbound method
    getHandler: () => ProbeController.prototype[method],
    getClass: () => ProbeController,
    switchToHttp: () => ({
      getRequest: () => ({
        headers: authorization ? { authorization } : {},
        user: role ? { id: "user-1", email: "a@b.c", role, isActive: true } : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe("JwtAuthGuard", () => {
  const reflector = new Reflector();
  const jwt = { verifyAsync: vi.fn() };
  const prisma = { user: { findFirst: vi.fn() } };
  const guard = new JwtAuthGuard(reflector, jwt as never, prisma as never);

  it("lets a @Public() route through with no token", async () => {
    await expect(guard.canActivate(httpContext("open"))).resolves.toBe(true);
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it("rejects a protected route when the token is missing", async () => {
    await expect(guard.canActivate(httpContext("closed"))).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(guard.canActivate(httpContext("closed"))).rejects.toBeInstanceOf(AppException);
  });
});

describe("RolesGuard", () => {
  const guard = new RolesGuard(new Reflector());

  it("rejects a viewer on an ADMIN route", () => {
    expect(() => guard.canActivate(httpContext("admin", undefined, "VIEWER"))).toThrow(
      AppException,
    );
    try {
      guard.canActivate(httpContext("admin", undefined, "VIEWER"));
    } catch (error) {
      expect(error).toMatchObject({ code: "FORBIDDEN" });
    }
  });

  it("allows an admin on an ADMIN route", () => {
    expect(guard.canActivate(httpContext("admin", undefined, "ADMIN"))).toBe(true);
  });

  it("allows any authenticated user when the route has no @Roles()", () => {
    expect(guard.canActivate(httpContext("closed", undefined, "VIEWER"))).toBe(true);
  });
});

describe("RolesGuard audit ADMIN routes (P7c)", () => {
  const guard = new RolesGuard(new Reflector());

  it("forbids VIEWER on ADMIN audit handlers", () => {
    expect(() => guard.canActivate(httpContext("admin", undefined, "VIEWER"))).toThrow(
      AppException,
    );
    try {
      guard.canActivate(httpContext("admin", undefined, "VIEWER"));
    } catch (error) {
      expect(error).toMatchObject({ code: "FORBIDDEN" });
    }
  });
});
