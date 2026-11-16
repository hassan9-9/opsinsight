import { HttpException, HttpStatus } from "@nestjs/common";

/**
 * Application error with a stable machine-readable code. Services throw these; the global
 * exception filter turns them into the API error envelope. Anything else (unexpected errors)
 * becomes a generic 500 with no internal details leaked.
 */
export class AppException extends HttpException {
  constructor(
    public readonly code: string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    public readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }

  static notFound(resource: string, id?: string): AppException {
    const suffix = id ? ` (${id})` : "";
    return new AppException("NOT_FOUND", `${resource} not found${suffix}`, HttpStatus.NOT_FOUND);
  }

  static forbidden(message = "You do not have permission to perform this action"): AppException {
    return new AppException("FORBIDDEN", message, HttpStatus.FORBIDDEN);
  }

  static unauthorized(message = "Authentication required"): AppException {
    return new AppException("UNAUTHORIZED", message, HttpStatus.UNAUTHORIZED);
  }

  static conflict(message: string, details?: unknown): AppException {
    return new AppException("CONFLICT", message, HttpStatus.CONFLICT, details);
  }

  static validation(message: string, details?: unknown): AppException {
    return new AppException("VALIDATION_ERROR", message, HttpStatus.BAD_REQUEST, details);
  }

  static aiNotConfigured(): AppException {
    return new AppException(
      "AI_NOT_CONFIGURED",
      "AI provider is not configured. Set AI_API_KEY to enable chat.",
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  static aiDailyCapExceeded(resetAt: string): AppException {
    return new AppException(
      "AI_DAILY_CAP_EXCEEDED",
      "Daily AI request cap exceeded. Try again after resetAt.",
      HttpStatus.TOO_MANY_REQUESTS,
      { resetAt },
    );
  }
}
