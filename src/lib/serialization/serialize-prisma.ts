/**
 * Recursive Seroval- & JSON-safe serializer for Prisma query results.
 * Converts Prisma Decimal instances, BigInt values, and Date objects
 * into plain strings so TanStack Start (Seroval) can serialize them cleanly.
 *
 * @module lib/serialization/serialize-prisma
 */

interface DecimalLike {
  toFixed: (...args: any[]) => string;
  toString: () => string;
}

export type Serialized<T> = T extends string | number | boolean | null | undefined
  ? T
  : T extends bigint
    ? string
    : T extends Date
      ? string
      : T extends DecimalLike
        ? string
        : T extends ReadonlyArray<infer U>
          ? Array<Serialized<U>>
          : T extends object
            ? { [K in keyof T]: Serialized<T[K]> }
            : T;

function isDecimalLike(value: unknown): value is DecimalLike {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.toFixed === 'function' &&
    typeof candidate.toString === 'function' &&
    // Prisma Decimal / decimal.js instances carry numeric mantissa/sign/exponent fields or custom prototype
    (Object.getPrototypeOf(value) !== Object.prototype ||
      ('d' in candidate && 'e' in candidate && 's' in candidate))
  );
}

/**
 * Recursively converts Prisma Decimal, BigInt, and Date values into plain strings
 * and rebuilds nested objects with plain Object.prototype for Seroval compatibility.
 */
export function serializeForClient<T>(value: T): Serialized<T> {
  if (value === null || value === undefined) {
    return value as Serialized<T>;
  }

  if (typeof value === 'bigint') {
    return value.toString() as Serialized<T>;
  }

  if (value instanceof Date) {
    return value.toISOString() as Serialized<T>;
  }

  if (isDecimalLike(value)) {
    return value.toString() as Serialized<T>;
  }

  if (Array.isArray(value)) {
    return value.map((item) => serializeForClient(item)) as Serialized<T>;
  }

  if (typeof value === 'object') {
    const plain: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (typeof val === 'function' || typeof val === 'symbol') continue;
      plain[key] = serializeForClient(val);
    }
    return plain as Serialized<T>;
  }

  return value as Serialized<T>;
}
