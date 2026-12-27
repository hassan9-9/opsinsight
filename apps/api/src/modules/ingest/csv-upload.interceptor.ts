import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { tmpdir } from "node:os";

import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { importQuerySchema } from "@opsinsight/shared";
import type { Request } from "express";
import multer from "multer";
import { finalize, type Observable } from "rxjs";

import { AppException } from "../../common/errors/app.exception";
import { AppConfigService } from "../../config/config.service";

const CSV_MIME = new Set([
  "text/csv",
  "application/csv",
  "text/plain",
  "application/vnd.ms-excel",
  "application/octet-stream",
]);

type UploadedFile = {
  path?: string;
  originalname?: string;
  mimetype?: string;
};

/**
 * Writes the multipart `file` field to a temp path and deletes it when the request finishes.
 * The size limit comes from UPLOAD_MAX_MB. Parsing itself is streamed from that file.
 */
@Injectable()
export class CsvUploadInterceptor implements NestInterceptor {
  constructor(private readonly config: AppConfigService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest<Request & { file?: UploadedFile }>();
    const parsed = importQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw AppException.validation("fileType must be PRODUCTS, STORES, SALES, or INVENTORY");
    }

    const upload = multer({
      storage: multer.diskStorage({
        destination: (_req, _file, callback) => callback(null, tmpdir()),
        filename: (_req, _file, callback) => callback(null, `opsinsight-${randomUUID()}.csv`),
      }),
      limits: { fileSize: this.config.get("UPLOAD_MAX_MB") * 1024 * 1024, files: 1 },
    }).single("file");

    await new Promise<void>((resolve, reject) => {
      upload(request, context.switchToHttp().getResponse(), (error: unknown) => {
        if (error instanceof Error) reject(error);
        else if (error) reject(new Error("CSV upload failed"));
        else resolve();
      });
    });

    const filePath = request.file?.path;
    const originalname = request.file?.originalname?.toLowerCase() ?? "";
    const mimetype = request.file?.mimetype;
    if (!filePath) throw AppException.validation('CSV file is required (multipart field "file")');
    if (!originalname.endsWith(".csv") || !mimetype || !CSV_MIME.has(mimetype)) {
      await unlink(filePath).catch(() => undefined);
      throw AppException.validation("Only .csv files are accepted");
    }

    return next.handle().pipe(
      finalize(() => {
        void unlink(filePath).catch(() => undefined);
      }),
    );
  }
}
