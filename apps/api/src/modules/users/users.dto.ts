import { createUserRequestSchema, temporaryPasswordResponseSchema } from "@opsinsight/shared";
import { createZodDto } from "nestjs-zod";

export class CreateUserRequestDto extends createZodDto(createUserRequestSchema) {}
export class TemporaryPasswordResponseDto extends createZodDto(temporaryPasswordResponseSchema) {}
