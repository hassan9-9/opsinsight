import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseInterceptors,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { importFileTypeSchema } from "@opsinsight/shared";
import type { Request, Response } from "express";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RawResponse } from "../../common/decorators/raw-response.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { AppException } from "../../common/errors/app.exception";
import type { AuthenticatedUser } from "../../common/guards/authenticated-user";
import { templateCsv } from "../ingest/csv-template";
import { CsvUploadInterceptor } from "../ingest/csv-upload.interceptor";
import { IngestService } from "../ingest/ingest.service";
import {
  ActiveDatasetResponseDto,
  CreateDatasetRequestDto,
  DatasetDetailDto,
  DatasetSummaryDto,
  DeletedDatasetResponseDto,
  ImportQueryDto,
  ImportSummaryDto,
  UpdateDatasetRequestDto,
} from "./datasets.dto";
import { DatasetsService } from "./datasets.service";

/**
 * Static paths (`active`, `templates`) are declared before `:id` so they are not parsed as ids.
 */
@ApiTags("datasets")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: "Missing or invalid access token" })
@Controller("datasets")
export class DatasetsController {
  constructor(
    private readonly datasets: DatasetsService,
    private readonly ingest: IngestService,
  ) {}

  @Get()
  @ApiOperation({ summary: "List datasets" })
  @ApiOkResponse({ type: DatasetSummaryDto, isArray: true })
  list(): ReturnType<DatasetsService["list"]> {
    return this.datasets.list();
  }

  @Get("active")
  @ApiOperation({ summary: "Return the signed-in user's active dataset" })
  @ApiOkResponse({ type: ActiveDatasetResponseDto })
  active(@CurrentUser() user: AuthenticatedUser): ReturnType<DatasetsService["active"]> {
    return this.datasets.active(user.id);
  }

  @Get("templates/:fileType")
  @RawResponse()
  @Header("content-type", "text/csv; charset=utf-8")
  @ApiProduces("text/csv")
  @ApiOperation({ summary: "Download a CSV template with a header and two example rows" })
  @ApiOkResponse({ description: "CSV template" })
  template(@Param("fileType") fileType: string, @Res({ passthrough: true }) res: Response): string {
    const parsed = importFileTypeSchema.safeParse(fileType);
    if (!parsed.success) {
      throw AppException.validation("fileType must be PRODUCTS, STORES, SALES, or INVENTORY");
    }
    res.setHeader("Content-Disposition", `attachment; filename="${parsed.data.toLowerCase()}.csv"`);
    return templateCsv(parsed.data);
  }

  @Get(":id")
  @ApiOperation({ summary: "Dataset detail, latest import per file type, and sample rows" })
  @ApiOkResponse({ type: DatasetDetailDto })
  @ApiNotFoundResponse({ description: "Dataset not found" })
  detail(@Param("id", ParseUUIDPipe) id: string): ReturnType<DatasetsService["detail"]> {
    return this.datasets.detail(id);
  }

  @Post()
  @Roles("ADMIN")
  @ApiForbiddenResponse({ description: "Admin role required" })
  @ApiOperation({ summary: "Create a dataset in IMPORTING status" })
  @ApiBody({ type: CreateDatasetRequestDto })
  @ApiCreatedResponse({ type: DatasetSummaryDto })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateDatasetRequestDto,
  ): ReturnType<DatasetsService["create"]> {
    return this.datasets.create(user.id, body.name);
  }

  @Patch(":id")
  @Roles("ADMIN")
  @ApiForbiddenResponse({ description: "Admin role required" })
  @ApiOperation({ summary: "Rename a dataset, archive it, or both" })
  @ApiBody({ type: UpdateDatasetRequestDto })
  @ApiOkResponse({ type: DatasetSummaryDto })
  @ApiNotFoundResponse({ description: "Dataset not found" })
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateDatasetRequestDto,
  ): ReturnType<DatasetsService["update"]> {
    return this.datasets.update(id, body);
  }

  @Delete(":id")
  @Roles("ADMIN")
  @ApiForbiddenResponse({ description: "Admin role required" })
  @ApiOperation({ summary: "Hard-delete a dataset, its facts, threads, and reports" })
  @ApiOkResponse({ type: DeletedDatasetResponseDto })
  @ApiNotFoundResponse({ description: "Dataset not found" })
  @ApiConflictResponse({ description: "Seeded datasets cannot be deleted" })
  remove(@Param("id", ParseUUIDPipe) id: string): ReturnType<DatasetsService["remove"]> {
    return this.datasets.remove(id);
  }

  @Post(":id/activate")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Select a READY dataset as this user's active dataset" })
  @ApiOkResponse({ type: DatasetSummaryDto })
  @ApiNotFoundResponse({ description: "Dataset not found" })
  @ApiConflictResponse({ description: "Dataset is not READY" })
  activate(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ): ReturnType<DatasetsService["activate"]> {
    return this.datasets.activate(user.id, id);
  }

  @Post(":id/imports")
  @HttpCode(HttpStatus.OK)
  @Roles("ADMIN")
  @UseInterceptors(CsvUploadInterceptor)
  @ApiConsumes("multipart/form-data")
  @ApiForbiddenResponse({ description: "Admin role required" })
  @ApiOperation({ summary: "Import a CSV file into a dataset" })
  @ApiQuery({ name: "fileType", enum: ["PRODUCTS", "STORES", "SALES", "INVENTORY"] })
  @ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: { file: { type: "string", format: "binary" } },
    },
  })
  @ApiOkResponse({ type: ImportSummaryDto })
  @ApiNotFoundResponse({ description: "Dataset not found" })
  @ApiConflictResponse({
    description: "Archived dataset, or sales/inventory before products and stores",
  })
  @ApiPayloadTooLargeResponse({ description: "File exceeds UPLOAD_MAX_MB" })
  importCsv(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() query: ImportQueryDto,
    @Req() req: Request & { file?: { path?: string } },
  ): ReturnType<IngestService["importCsv"]> {
    const filePath = req.file?.path;
    if (!filePath) throw AppException.validation('CSV file is required (multipart field "file")');
    return this.ingest.importCsv(id, query.fileType, filePath);
  }
}
