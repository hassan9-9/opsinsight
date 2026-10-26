import { Controller, Get, HttpStatus, Res } from "@nestjs/common";
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";

import type { Liveness } from "@opsinsight/shared";

import { Public } from "../../common/decorators/public.decorator";
import { HealthService } from "./health.service";

@ApiTags("health")
@Public()
@Controller("health")
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOperation({ summary: "Liveness: the process is running" })
  @ApiOkResponse({ description: "Service is alive" })
  liveness(): Liveness {
    return this.health.liveness();
  }

  @Get("ready")
  @ApiOperation({ summary: "Readiness: Postgres and Redis are reachable" })
  @ApiOkResponse({ description: "All dependencies are up" })
  @ApiServiceUnavailableResponse({ description: "At least one dependency is down" })
  async readiness(@Res({ passthrough: true }) res: Response) {
    const readiness = await this.health.readiness();
    res.status(readiness.status === "ready" ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return readiness;
  }
}
