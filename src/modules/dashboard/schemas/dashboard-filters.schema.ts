/**
 * PK-Type-Aware Zod Validation Schemas & Query Filter Parsers
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/schemas/dashboard-filters.schema
 */

import { z } from 'zod'
import { DashboardValidationError } from '../utils/dashboard-errors'

export const MAX_DATE_RANGE_DAYS = 366

/** BigInt entities: branches, warehouses, products, inventory_items, POs, shifts, transfers */
export const NumericBigIntIdSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{0,18}$/, 'Must be a valid positive numeric identifier')

/** UUID entities: inventory_count_sessions, app_notifications, dashboard_export_jobs, pos_devices */
export const UuidIdSchema = z
  .string()
  .trim()
  .uuid('Must be a valid UUID identifier')

/** TEXT UUID/string entities: pos_terminals, stores */
export const TerminalIdSchema = z
  .string()
  .trim()
  .min(1, 'Terminal identifier is required')
  .max(64, 'Terminal identifier exceeds maximum length')
  .regex(/^[A-Za-z0-9_-]+$/, 'Terminal identifier contains invalid characters')

export const IsoDateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD')
  .refine((val) => {
    const parsed = new Date(`${val}T00:00:00.000Z`)
    if (Number.isNaN(parsed.getTime())) return false
    return parsed.toISOString().slice(0, 10) === val
  }, 'Invalid calendar date')

export const SortOrderSchema = z.enum(['asc', 'desc']).default('desc')

export const DashboardPaginationSchema = z.object({
  page: z.coerce.number().int().min(1, 'page must be >= 1').default(1),
  page_size: z.coerce
    .number()
    .int()
    .min(1, 'page_size must be >= 1')
    .max(100, 'page_size cannot exceed 100')
    .default(25),
})

function validateDateSpan(
  data: { date_from?: string; date_to?: string },
  ctx: z.RefinementCtx,
): void {
  if (data.date_from && data.date_to) {
    if (data.date_from > data.date_to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['date_from'],
        message: 'date_from must be less than or equal to date_to',
      })
      return
    }
    const fromMs = Date.parse(`${data.date_from}T00:00:00.000Z`)
    const toMs = Date.parse(`${data.date_to}T00:00:00.000Z`)
    const diffDays = Math.floor((toMs - fromMs) / 86_400_000) + 1
    if (diffDays > MAX_DATE_RANGE_DAYS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['date_to'],
        message: `Date range cannot exceed ${MAX_DATE_RANGE_DAYS} days`,
      })
    }
  }
}

export const DashboardDateRangeSchema = z
  .object({
    date_from: IsoDateOnlySchema.optional(),
    date_to: IsoDateOnlySchema.optional(),
  })
  .superRefine(validateDateSpan)

export const DashboardCommonFilterSchema = DashboardPaginationSchema.extend({
  branch_id: NumericBigIntIdSchema.optional(),
  warehouse_id: NumericBigIntIdSchema.optional(),
  date_from: IsoDateOnlySchema.optional(),
  date_to: IsoDateOnlySchema.optional(),
  search: z.string().trim().max(120, 'search cannot exceed 120 characters').optional(),
  status: z.string().trim().max(60, 'status cannot exceed 60 characters').optional(),
  sort_by: z
    .string()
    .trim()
    .max(60)
    .regex(/^[a-zA-Z0-9_]+$/, 'sort_by contains invalid characters')
    .optional(),
  sort_order: SortOrderSchema.optional().default('desc'),
  lookback_days: z.coerce.number().int().min(1).max(366).optional(),
  granularity: z.enum(['day', 'week', 'month']).optional(),
}).superRefine(validateDateSpan)

export type DashboardCommonFilterInput = z.infer<typeof DashboardCommonFilterSchema>

/**
 * Parse URL searchParams into validated DashboardCommonFilterInput, converting empty strings to undefined.
 */
export function parseDashboardFilterSearchParams(
  url: URL,
  options?: {
    allowedSortFields?: readonly string[]
    allowedStatuses?: readonly string[]
  },
): DashboardCommonFilterInput {
  const raw: Record<string, string> = {}
  for (const [key, value] of url.searchParams.entries()) {
    const trimmed = value.trim()
    if (trimmed !== '') {
      raw[key] = trimmed
    }
  }

  const parsed = DashboardCommonFilterSchema.parse(raw)

  if (parsed.sort_by && options?.allowedSortFields) {
    if (!options.allowedSortFields.includes(parsed.sort_by)) {
      throw new DashboardValidationError(
        `Unsupported sort_by '${parsed.sort_by}'`,
        { allowed_sort_fields: [...options.allowedSortFields] },
      )
    }
  }

  if (parsed.status && options?.allowedStatuses) {
    const normalized = parsed.status.toUpperCase()
    if (!options.allowedStatuses.includes(normalized)) {
      throw new DashboardValidationError(
        `Unsupported status '${parsed.status}'`,
        { allowed_statuses: [...options.allowedStatuses] },
      )
    }
    parsed.status = normalized
  }

  return parsed
}

/**
 * Validate sort field against a strict SQL column whitelist to prevent SQL injection.
 */
export function resolveSortColumn(
  sortBy: string | null | undefined,
  columnMap: Record<string, string>,
  defaultColumn: string,
): string {
  if (!sortBy) return defaultColumn
  const mapped = columnMap[sortBy]
  if (!mapped) {
    throw new DashboardValidationError(`Unsupported sort_by '${sortBy}'`, {
      allowed_sort_fields: Object.keys(columnMap),
    })
  }
  return mapped
}
