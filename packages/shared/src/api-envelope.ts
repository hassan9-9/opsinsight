/**
 * Response envelope used by every OpsInsight API endpoint (docs/architecture.md section 8).
 *
 * Success:  { success: true,  data, meta? }
 * Failure:  { success: false, error: { code, message, details?, correlationId } }
 */

export interface ApiMeta {
  page?: number;
  pageSize?: number;
  total?: number;
  [key: string]: unknown;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: ApiMeta;
}

export interface ApiErrorBody {
  /** Stable, machine-readable code, e.g. "VALIDATION_ERROR", "NOT_FOUND". */
  code: string;
  /** Human-readable, safe to show to an end user. */
  message: string;
  /** Optional structured details (validation issues, field names). Never stack traces. */
  details?: unknown;
  /** Correlation id of the request that failed; appears in the API logs. */
  correlationId: string;
}

export interface ApiFailure {
  success: false;
  error: ApiErrorBody;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export function isApiSuccess<T>(response: ApiResponse<T>): response is ApiSuccess<T> {
  return response.success === true;
}
