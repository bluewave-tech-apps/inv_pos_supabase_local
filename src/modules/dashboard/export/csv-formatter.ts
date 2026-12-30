/**
 * UTF-8 BOM CSV Formatter with Formula Injection Sanitization
 * Feature: 021-company-dashboard-api (T160)
 * @module modules/dashboard/export/csv-formatter
 */

import type { ExportColumnDefinition } from '../schemas/dashboard-export.schema'

const FORMULA_TRIGGER_PATTERN = /^[=+\-@\t\r]/

export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) {
    return ''
  }
  const str =
    value instanceof Date
      ? value.toISOString()
      : typeof value === 'bigint'
        ? value.toString()
        : String(value)

  // Neutralize spreadsheet formula injection payloads (`=SUM()`, `+`, `-`, `@`, `\t`, `\r`)
  if (FORMULA_TRIGGER_PATTERN.test(str)) {
    return `'${str}`
  }
  return str
}

function escapeCsvCell(raw: unknown): string {
  const sanitized = sanitizeSpreadsheetCell(raw)
  if (
    sanitized.includes(',') ||
    sanitized.includes('"') ||
    sanitized.includes('\n') ||
    sanitized.includes('\r')
  ) {
    return `"${sanitized.replace(/"/g, '""')}"`
  }
  return sanitized
}

export function formatRowsToCsv(
  columns: ExportColumnDefinition[],
  rows: Array<Record<string, unknown>>,
): string {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(',')
  const dataLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(row[c.key])).join(','),
  )

  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`
}
