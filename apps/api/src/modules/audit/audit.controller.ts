import { Controller, Get, Query } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";

import { Roles } from "../../common/decorators/roles.decorator";
import { AuditQueryService } from "./audit-query.service";
import {
  AuditFiltersResponseDto,
  LlmCallAuditQueryDto,
  LlmCallAuditRowDto,
  ToolCallAuditQueryDto,
  ToolCallAuditRowDto,
  UsageDailyQueryDto,
  UsageDailyRowDto,
} from "./audit.dto";

@ApiTags("audit")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: "Missing or invalid access token" })
@ApiForbiddenResponse({ description: "Admin role required" })
@Roles("ADMIN")
@Controller("audit")
export class AuditController {
  constructor(private readonly auditQuery: AuditQueryService) {}

  @Get("tool-calls")
  @ApiOperation({ summary: "Paginated ToolCallAudit rows with filters (ADMIN)" })
  @ApiOkResponse({ type: ToolCallAuditRowDto, isArray: true })
  listToolCalls(
    @Query() query: ToolCallAuditQueryDto,
  ): ReturnType<AuditQueryService["listToolCalls"]> {
    return this.auditQuery.listToolCalls(query);
  }

  @Get("llm-calls")
  @ApiOperation({ summary: "Paginated LlmCallAudit rows with filters (ADMIN)" })
  @ApiOkResponse({ type: LlmCallAuditRowDto, isArray: true })
  listLlmCalls(
    @Query() query: LlmCallAuditQueryDto,
  ): ReturnType<AuditQueryService["listLlmCalls"]> {
    return this.auditQuery.listLlmCalls(query);
  }

  @Get("usage/daily")
  @ApiOperation({ summary: "Daily usage aggregates with zero-filled days (ADMIN)" })
  @ApiOkResponse({ type: UsageDailyRowDto, isArray: true })
  usageDaily(@Query() query: UsageDailyQueryDto): ReturnType<AuditQueryService["usageDaily"]> {
    return this.auditQuery.usageDaily(query);
  }

  @Get("filters")
  @ApiOperation({ summary: "Distinct tools, models, users, and datasets for filter UIs" })
  @ApiOkResponse({ type: AuditFiltersResponseDto })
  filters(): ReturnType<AuditQueryService["filters"]> {
    return this.auditQuery.filters();
  }
}
