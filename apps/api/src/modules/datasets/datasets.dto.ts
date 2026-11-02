import {
  activeDatasetResponseSchema,
  createDatasetRequestSchema,
  datasetDetailSchema,
  datasetSummarySchema,
  importQuerySchema,
  importSummarySchema,
  updateDatasetRequestSchema,
} from "@opsinsight/shared";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export class CreateDatasetRequestDto extends createZodDto(createDatasetRequestSchema) {}
export class UpdateDatasetRequestDto extends createZodDto(updateDatasetRequestSchema) {}
export class DatasetSummaryDto extends createZodDto(datasetSummarySchema) {}
export class DatasetDetailDto extends createZodDto(datasetDetailSchema) {}
export class ActiveDatasetResponseDto extends createZodDto(activeDatasetResponseSchema) {}
export class ImportSummaryDto extends createZodDto(importSummarySchema) {}
export class ImportQueryDto extends createZodDto(importQuerySchema) {}
export class DeletedDatasetResponseDto extends createZodDto(
  z.object({ deleted: z.literal(true) }).strict(),
) {}
