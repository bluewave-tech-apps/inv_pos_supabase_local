export type EmployeeLookupWhere =
  | { authUserId: string }
  | { OR: Array<{ authUserId: string } | { email: string }> }

/**
 * Build a safe Prisma `where` clause for looking up an Employee linked to a Supabase Auth user.
 * Omits the `email` branch when `email` is missing/blank to avoid Prisma turning `{ email: undefined }`
 * into an empty filter `{}` inside `OR` (which would match any row).
 */
export function buildEmployeeLookupWhere(
  authUserId: string,
  email?: string | null
): EmployeeLookupWhere {
  const normalizedEmail = email?.trim()
  if (!normalizedEmail) {
    return { authUserId }
  }

  return {
    OR: [{ authUserId }, { email: normalizedEmail }],
  }
}
