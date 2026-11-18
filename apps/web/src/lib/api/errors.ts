/**
 * Typed failure from the OpsInsight API envelope (or a transport failure before a body exists).
 */
export class ApiError extends Error {
  readonly code: string;
  readonly details?: unknown;
  readonly correlationId?: string;
  readonly status: number;

  constructor(params: {
    code: string;
    message: string;
    status: number;
    details?: unknown;
    correlationId?: string;
  }) {
    super(params.message);
    this.name = "ApiError";
    this.code = params.code;
    this.status = params.status;
    this.details = params.details;
    this.correlationId = params.correlationId;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
