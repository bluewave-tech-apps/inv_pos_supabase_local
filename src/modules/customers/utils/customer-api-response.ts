/**
 * BigInt & Decimal safe API response helpers for Customer Management routes.
 */

import { sanitizeClientErrorMessage } from '@/lib/security/error-sanitizer';
import { AuthGuardError } from '@/modules/auth/services/request-guard.server';

export function serializeJsonSafe<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, v) => {
      if (typeof v === 'bigint') return v.toString();
      if (v && typeof v === 'object' && 'toFixed' in v && typeof v.toFixed === 'function') {
        return v.toString();
      }
      return v;
    })
  ) as T;
}

const NO_STORE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
};

export function jsonOk(data: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(serializeJsonSafe(data)), {
    status: 200,
    ...init,
    headers: { ...NO_STORE_HEADERS, ...(init?.headers ?? {}) },
  });
}

export function jsonCreated(data: unknown): Response {
  return new Response(JSON.stringify(serializeJsonSafe(data)), {
    status: 201,
    headers: NO_STORE_HEADERS,
  });
}

export function jsonError(err: unknown): Response {
  if (err instanceof AuthGuardError) {
    return new Response(
      JSON.stringify({ error: err.message, code: err.code }),
      { status: err.status, headers: NO_STORE_HEADERS }
    );
  }

  const errorObj = err as {
    status?: number;
    code?: string;
    message?: string;
    name?: string;
    issues?: unknown;
    details?: unknown;
  };

  let status = errorObj?.status ?? 500;
  if (errorObj?.name === 'ZodError') status = 400;
  if (errorObj?.code === 'P2002' || errorObj?.code === 'DUPLICATE_BLOCKED') status = 409;
  if (errorObj?.code === 'P2025' || errorObj?.code === 'NOT_FOUND') status = 404;
  if (errorObj?.code === 'WALKIN_PROTECTED' || errorObj?.code === 'INVALID_STATE') status = 400;

  const sanitized = sanitizeClientErrorMessage(err, 'Internal server error');
  const message = sanitized.message;

  return new Response(
    JSON.stringify(
      serializeJsonSafe({
        error: message,
        code: sanitized.isInternalError ? 'INTERNAL_ERROR' : (errorObj?.code ?? 'CUSTOMER_ERROR'),
        ...(errorObj?.issues && !sanitized.isInternalError ? { issues: errorObj.issues } : {}),
        ...(errorObj?.details && !sanitized.isInternalError ? { details: errorObj.details } : {}),
      })
    ),
    {
      status,
      headers: NO_STORE_HEADERS,
    }
  );
}

export async function parseJsonBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  const text = await request.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}
