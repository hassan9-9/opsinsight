import { loginRequestSchema, loginResponseSchema, userResponseSchema } from "@opsinsight/shared";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export class LoginRequestDto extends createZodDto(loginRequestSchema) {}
export class LoginResponseDto extends createZodDto(loginResponseSchema) {}
export class UserResponseDto extends createZodDto(userResponseSchema) {}

export class LogoutResponseDto extends createZodDto(
  z.object({ loggedOut: z.literal(true) }).strict(),
) {}
