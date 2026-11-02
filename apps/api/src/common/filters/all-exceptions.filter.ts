import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { ZodValidationException } from "nestjs-zod";
import { Logger } from "nestjs-pino";

import type { ApiFailure } from "@opsinsight/shared";

import { AppException } from "../errors/app.exception";
import { getCorrelationId } from "../correlation-id";

/**
 * Converts every thrown error into the API failure envelope.
 *
 * - AppException            -> its code/message/details and status
 * - ZodValidationException  -> VALIDATION_ERROR with flattened issues (400)
 * - other HttpException     -> HTTP_<STATUS> with Nest's message
 * - anything else           -> INTERNAL_ERROR 500, details never leaked, logged with stack
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: Logger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const correlationId = getCorrelationId(request);

    const { status, body } = this.toEnvelope(exception, correlationId);

    if (status >= 500) {
      this.logger.error(
        { err: exception, correlationId, path: request.url, method: request.method },
        "Unhandled exception",
      );
    } else {
      this.logger.warn(
        { correlationId, path: request.url, method: request.method, code: body.error.code },
        body.error.message,
      );
    }

    response.status(status).json(body);
  }

  toEnvelope(exception: unknown, correlationId: string): { status: number; body: ApiFailure } {
    if (exception instanceof ZodValidationException) {
      const zodError: unknown = exception.getZodError();
      const issues =
        zodError && typeof zodError === "object" && "issues" in zodError
          ? zodError.issues
          : undefined;
      return {
        status: HttpStatus.BAD_REQUEST,
        body: {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed",
            details: issues,
            correlationId,
          },
        },
      };
    }

    if (exception instanceof AppException) {
      return {
        status: exception.getStatus(),
        body: {
          success: false,
          error: {
            code: exception.code,
            message: exception.message,
            details: exception.details,
            correlationId,
          },
        },
      };
    }

    if (isFileTooLarge(exception)) {
      return {
        status: HttpStatus.PAYLOAD_TOO_LARGE,
        body: {
          success: false,
          error: {
            code: "PAYLOAD_TOO_LARGE",
            message: "CSV file exceeds the upload size limit",
            correlationId,
          },
        },
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw: unknown = exception.getResponse();
      const message =
        typeof raw === "string"
          ? raw
          : typeof raw === "object" && raw !== null && "message" in raw
            ? String(raw.message)
            : exception.message;
      return {
        status,
        body: {
          success: false,
          error: { code: `HTTP_${status}`, message, correlationId },
        },
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected error occurred",
          correlationId,
        },
      },
    };
  }
}

function isFileTooLarge(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "LIMIT_FILE_SIZE"
  );
}
