import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Response } from "express";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RawResponse } from "../../common/decorators/raw-response.decorator";
import type { AuthenticatedUser } from "../../common/guards/authenticated-user";
import {
  CreateReportRequestDto,
  ReportDetailDto,
  ReportSummaryDto,
  SuggestedWeekResponseDto,
} from "./reports.dto";
import { ReportsService } from "./reports.service";

@ApiTags("reports")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: "Authentication required" })
@Controller("reports")
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  @ApiOperation({ summary: "List reports for READY datasets (newest first)" })
  @ApiOkResponse({ type: ReportSummaryDto, isArray: true })
  list(): ReturnType<ReportsService["list"]> {
    return this.reports.list();
  }

  @Get("suggested-week")
  @ApiOperation({
    summary: "Default Monday for the caller's active READY dataset (before posting a report)",
  })
  @ApiOkResponse({ type: SuggestedWeekResponseDto })
  suggestedWeek(
    @CurrentUser() user: AuthenticatedUser,
  ): ReturnType<ReportsService["suggestedWeek"]> {
    return this.reports.suggestedWeek(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Enqueue a weekly report for the caller's active READY dataset",
  })
  @ApiBody({ type: CreateReportRequestDto })
  @ApiOkResponse({ type: ReportSummaryDto, description: "Existing DONE or newly queued report" })
  @ApiCreatedResponse({ type: ReportSummaryDto })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateReportRequestDto,
  ): ReturnType<ReportsService["create"]> {
    return this.reports.create({
      userId: user.id,
      weekStart: body.weekStart,
      regenerate: body.regenerate,
    });
  }

  @Get(":id")
  @ApiOperation({ summary: "Report detail including KPIs and Markdown when available" })
  @ApiOkResponse({ type: ReportDetailDto })
  detail(@Param("id", ParseUUIDPipe) id: string): ReturnType<ReportsService["detail"]> {
    return this.reports.detail(id);
  }

  @Get(":id/download")
  @RawResponse()
  @Header("content-type", "text/markdown; charset=utf-8")
  @ApiProduces("text/markdown")
  @ApiOperation({ summary: "Download the report Markdown attachment" })
  @ApiOkResponse({ description: "Markdown file" })
  async download(
    @Param("id", ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const file = await this.reports.download(id);
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    return file.content;
  }

  @Post(":id/retry")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Re-enqueue a FAILED report with the same jobId" })
  @ApiOkResponse({ type: ReportSummaryDto })
  retry(@Param("id", ParseUUIDPipe) id: string): ReturnType<ReportsService["retry"]> {
    return this.reports.retry(id);
  }
}
