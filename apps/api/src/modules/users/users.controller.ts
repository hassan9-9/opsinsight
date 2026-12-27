import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/guards/authenticated-user";
import { UserResponseDto } from "../auth/auth.dto";
import { CreateUserRequestDto, TemporaryPasswordResponseDto } from "./users.dto";
import { UsersService } from "./users.service";

@ApiTags("users")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: "Missing or invalid access token" })
@ApiForbiddenResponse({ description: "Admin role required" })
@Roles("ADMIN")
@Controller("users")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: "List users" })
  @ApiOkResponse({ type: UserResponseDto, isArray: true })
  list(): ReturnType<UsersService["list"]> {
    return this.users.list();
  }

  @Post()
  @ApiOperation({ summary: "Create a user and return a one-time temporary password" })
  @ApiBody({ type: CreateUserRequestDto })
  @ApiCreatedResponse({ type: TemporaryPasswordResponseDto })
  @ApiConflictResponse({ description: "Email is already in use" })
  create(@Body() body: CreateUserRequestDto): ReturnType<UsersService["create"]> {
    return this.users.create(body.email, body.role);
  }

  @Post(":id/deactivate")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Deactivate a user" })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiNotFoundResponse({ description: "User not found" })
  @ApiConflictResponse({
    description: "Self-deactivation, last active admin, or already inactive",
  })
  deactivate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): ReturnType<UsersService["deactivate"]> {
    return this.users.deactivate(actor.id, id);
  }

  @Post(":id/reset-password")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Set a new temporary password and revoke the user's sessions" })
  @ApiOkResponse({ type: TemporaryPasswordResponseDto })
  @ApiNotFoundResponse({ description: "User not found" })
  resetPassword(@Param("id", ParseUUIDPipe) id: string): ReturnType<UsersService["resetPassword"]> {
    return this.users.resetPassword(id);
  }
}
