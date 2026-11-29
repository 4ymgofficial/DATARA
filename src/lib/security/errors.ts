/**
 * Safe Error Serialization
 *
 * Prevents leaking internal stack traces, SQL errors, or secret configuration
 * details to clients while preserving structured error codes.
 */

import type { ApiErrorCode, ApiErrorResponse } from '@/types/api';

export class ApplicationError extends Error {
  readonly code: ApiErrorCode;
  readonly statusCode: number;

  constructor(code: ApiErrorCode, message: string, statusCode = 400) {
    super(message);
    this.name = 'ApplicationError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function toSafeErrorResponse(error: unknown, requestId?: string): ApiErrorResponse {
  if (error instanceof ApplicationError) {
    return {
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        requestId,
      },
    };
  }

  return {
    ok: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred. Please try again later.',
      requestId,
    },
  };
}
