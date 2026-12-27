import { toolExecuteRequestSchema, toolResultSchema } from "@opsinsight/shared";
import { createZodDto } from "nestjs-zod";

export class ToolExecuteRequestDto extends createZodDto(toolExecuteRequestSchema) {}
export class ToolResultDto extends createZodDto(toolResultSchema) {}
