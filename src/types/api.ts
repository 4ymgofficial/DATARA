/**
 * Standardized API Contract Types
 */

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'IDEMPOTENCY_CONFLICT'
  | 'RATE_LIMITED'
  | 'NOT_IMPLEMENTED_IN_PHASE'
  | 'INTERNAL_ERROR';

export interface ApiErrorPayload {
  readonly code: ApiErrorCode;
  readonly message: string;
  readonly details?: Record<string, string[]>;
  readonly requestId?: string;
}

export interface ApiSuccessResponse<T> {
  readonly ok: true;
  readonly data: T;
  readonly meta?: {
    readonly phase: string;
    readonly timestamp: string;
  };
}

export interface ApiErrorResponse {
  readonly ok: false;
  readonly error: ApiErrorPayload;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;
