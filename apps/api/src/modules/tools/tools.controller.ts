import { Body, Controller, HttpCode, HttpStatus, Param, Post, Req } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Request } from "express";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { AppException } from "../../common/errors/app.exception";
import { getCorrelationId } from "../../common/correlation-id";
import type { AuthenticatedUser } from "../../common/guards/authenticated-user";
import { AppConfigService } from "../../config/config.service";
import { DatasetsService } from "../datasets/datasets.service";
import { ToolExecuteRequestDto, ToolResultDto } from "./tools.dto";
import { ToolsService } from "./tools.service";

/**
 * Admin-only debug surface for running allowlisted tools without an LLM.
 * Registered routes exist in every environment; production calls are refused.
 */
@ApiTags("tools")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: "Missing or invalid access token" })
@ApiForbiddenResponse({ description: "Admin role required, or production debug is disabled" })
@Roles("ADMIN")
@Controller("tools")
export class ToolsController {
  constructor(
    private readonly tools: ToolsService,
    private readonly datasets: DatasetsService,
    private readonly config: AppConfigService,
  ) {}

  @Post(":name/execute")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Execute an allowlisted tool against the active dataset (non-production only)",
  })
  @ApiBody({ type: ToolExecuteRequestDto })
  @ApiOkResponse({ type: ToolResultDto })
  @ApiNotFoundResponse({ description: "Tool or active dataset not found" })
  async execute(
    @Param("name") name: string,
    @Body() body: ToolExecuteRequestDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<ReturnType<ToolsService["execute"]>> {
    if (this.config.isProduction) {
      throw AppException.forbidden("Tool debug execution is disabled in production");
    }
    const active = await this.datasets.active(user.id);
    if (!active.dataset) {
      throw AppException.conflict("Activate a READY dataset before running tools");
    }
    return this.tools.execute({
      name,
      rawArgs: body.args,
      userId: user.id,
      datasetId: active.dataset.id,
      correlationId: getCorrelationId(req),
      source: "debug",
    });
  }
}
