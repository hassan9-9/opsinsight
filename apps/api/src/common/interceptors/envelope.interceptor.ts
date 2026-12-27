import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { map, type Observable } from "rxjs";

import type { ApiSuccess } from "@opsinsight/shared";

import { RAW_RESPONSE_KEY } from "../decorators/raw-response.decorator";

/**
 * Wraps controller return values in the success envelope so handlers return plain data.
 * Handlers that already return an envelope (success key present) are passed through untouched,
 * which lets paginated endpoints attach `meta`. `@RawResponse()` skips the envelope.
 */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const raw = this.reflector.get<boolean>(RAW_RESPONSE_KEY, context.getHandler());
    if (raw) return next.handle();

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
