/**
 * BigInt & Decimal safe API response helpers for Customer Management routes.
 */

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

  const message =
    errorObj?.message || (err instanceof Error ? err.message : 'Internal server error');

  return new Response(
    JSON.stringify(
      serializeJsonSafe({
        error: message,
        code: errorObj?.code ?? 'CUSTOMER_ERROR',
        ...(errorObj?.issues ? { issues: errorObj.issues } : {}),
        ...(errorObj?.details ? { details: errorObj.details } : {}),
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
