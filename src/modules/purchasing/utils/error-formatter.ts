/**
 * Purchasing UI Error Formatting Helper
 * @module modules/purchasing/utils/error-formatter
 */

import { ZodError } from 'zod';

interface SerializedZodIssue {
  path?: Array<string | number>;
  message?: string;
}

function formatZodIssues(issues: SerializedZodIssue[]): string | null {
  const formatted = issues
    .map((issue) => {
      if (!issue || typeof issue.message !== 'string' || !issue.message.trim()) {
        return null;
      }
      const path = Array.isArray(issue.path) && issue.path.length > 0 ? issue.path.join('.') : null;
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .filter((entry): entry is string => entry !== null);

  return formatted.length > 0 ? formatted.join('; ') : null;
}

/**
 * Converts ZodErrors, serialized Zod issue JSON strings (from server functions),
 * and standard Error objects into concise user-facing error messages.
 */
export function formatPurchasingError(error: unknown, fallback: string): string {
  if (error instanceof ZodError) {
    return formatZodIssues(error.issues) ?? fallback;
  }

  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';

  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return fallback;
  }

  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const formatted = formatZodIssues(parsed as SerializedZodIssue[]);
        if (formatted) {
          return formatted;
        }
      }
    } catch {
      // Not valid JSON; fall through to raw message.
    }
  }

  return trimmed;
}
