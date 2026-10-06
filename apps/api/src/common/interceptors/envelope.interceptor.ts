import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { map, type Observable } from "rxjs";

import type { ApiSuccess } from "@opsinsight/shared";

/**
 * Wraps controller return values in the success envelope so handlers return plain data.
 * Handlers that already return an envelope (success key present) are passed through untouched,
 * which lets paginated endpoints attach `meta`.
 */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((value: unknown) => {
        if (isEnvelope(value)) {
          return value;
        }
        const envelope: ApiSuccess<unknown> = { success: true, data: value ?? null };
        return envelope;
      }),
    );
  }
}

function isEnvelope(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "success" in value &&
    typeof value.success === "boolean"
  );
}
