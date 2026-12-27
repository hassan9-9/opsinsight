import { Module } from "@nestjs/common";

import { CsvUploadInterceptor } from "./csv-upload.interceptor";
import { IngestService } from "./ingest.service";

@Module({
  providers: [IngestService, CsvUploadInterceptor],
  exports: [IngestService, CsvUploadInterceptor],
})
export class IngestModule {}
