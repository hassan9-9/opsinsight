import {
  createReportRequestSchema,
  reportDetailSchema,
  reportSummarySchema,
  retryReportRequestSchema,
  suggestedWeekResponseSchema,
} from "@opsinsight/shared";
import { createZodDto } from "nestjs-zod";

export class CreateReportRequestDto extends createZodDto(createReportRequestSchema) {}
export class RetryReportRequestDto extends createZodDto(retryReportRequestSchema) {}
export class ReportSummaryDto extends createZodDto(reportSummarySchema) {}
export class ReportDetailDto extends createZodDto(reportDetailSchema) {}
export class SuggestedWeekResponseDto extends createZodDto(suggestedWeekResponseSchema) {}
