import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { SkipThrottle, Throttle, ThrottlerGuard } from "@nestjs/throttler";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Request, Response } from "express";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import type { AuthenticatedUser } from "../../common/guards/authenticated-user";
import { LoginRequestDto, LoginResponseDto, LogoutResponseDto, UserResponseDto } from "./auth.dto";
import { AuthService } from "./auth.service";
import { REFRESH_COOKIE_NAME } from "./refresh-token";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @SkipThrottle({ chat: true })
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Sign in with email and password" })
  @ApiBody({ type: LoginRequestDto })
  @ApiOkResponse({ type: LoginResponseDto, description: "Access token plus the current user" })
  @ApiUnauthorizedResponse({ description: "Invalid email or password" })
  @ApiTooManyRequestsResponse({ description: "Too many login attempts" })
  login(
    @Body() body: LoginRequestDto,
    @Res({ passthrough: true }) res: Response,
  ): ReturnType<AuthService["login"]> {
    return this.auth.login(body.email, body.password, res);
  }

  @Public()
  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(REFRESH_COOKIE_NAME)
  @ApiOperation({ summary: "Rotate the refresh cookie and issue a new access token" })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiUnauthorizedResponse({ description: "Missing, expired, or reused refresh token" })
  refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): ReturnType<AuthService["refresh"]> {
    return this.auth.refresh(readRefreshCookie(req), res);
  }

  @Public()
  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(REFRESH_COOKIE_NAME)
  @ApiOperation({ summary: "Revoke the refresh token and clear the cookie" })
  @ApiOkResponse({ type: LogoutResponseDto })
  logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): ReturnType<AuthService["logout"]> {
    return this.auth.logout(readRefreshCookie(req), res);
  }

  @Get("me")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Return the signed-in user" })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: "Missing or invalid access token" })
  me(@CurrentUser() user: AuthenticatedUser): ReturnType<AuthService["me"]> {
    return this.auth.me(user);
  }
}

function readRefreshCookie(req: Request): string | undefined {
  const cookies: unknown = req.cookies;
  if (typeof cookies !== "object" || cookies === null) return undefined;
  const value = (cookies as Record<string, unknown>)[REFRESH_COOKIE_NAME];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
