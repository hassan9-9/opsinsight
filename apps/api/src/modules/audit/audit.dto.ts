import {
  auditFiltersResponseSchema,
  llmCallAuditQuerySchema,
  llmCallAuditRowSchema,
  toolCallAuditQuerySchema,
  toolCallAuditRowSchema,
  usageDailyQuerySchema,
  usageDailyRowSchema,
} from "@opsinsight/shared";
import { createZodDto } from "nestjs-zod";

export class ToolCallAuditQueryDto extends createZodDto(toolCallAuditQuerySchema) {}
export class LlmCallAuditQueryDto extends createZodDto(llmCallAuditQuerySchema) {}
export class UsageDailyQueryDto extends createZodDto(usageDailyQuerySchema) {}
export class ToolCallAuditRowDto extends createZodDto(toolCallAuditRowSchema) {}
export class LlmCallAuditRowDto extends createZodDto(llmCallAuditRowSchema) {}
export class UsageDailyRowDto extends createZodDto(usageDailyRowSchema) {}
export class AuditFiltersResponseDto extends createZodDto(auditFiltersResponseSchema) {}
