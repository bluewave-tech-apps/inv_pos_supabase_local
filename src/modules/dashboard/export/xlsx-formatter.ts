/**
 * ExcelJS XLSX Formatter with Metadata Header Block & Formula Neutralization
 * Feature: 021-company-dashboard-api (T161)
 * @module modules/dashboard/export/xlsx-formatter
 */

import ExcelJS from 'exceljs'
import { sanitizeSpreadsheetCell } from './csv-formatter'
import type { ExportColumnDefinition } from '../schemas/dashboard-export.schema'

export interface XlsxExportMetadata {
  title: string
  dataset: string
  generatedAt: string
  currencyCode: string
  filtersSummary: string
}

export async function formatRowsToXlsx(
  columns: ExportColumnDefinition[],
  rows: Array<Record<string, unknown>>,
  metadata: XlsxExportMetadata,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Company Operations Dashboard'
  workbook.created = new Date()

  const sheet = workbook.addWorksheet(metadata.title.slice(0, 31) || 'Export')

  // Metadata Header Block (FR-038)
  sheet.addRow(['Report', metadata.title])
  sheet.addRow(['Dataset', metadata.dataset])
  sheet.addRow(['Generated At', metadata.generatedAt])
  sheet.addRow(['Base Currency', metadata.currencyCode])
  sheet.addRow(['Applied Filters', metadata.filtersSummary])
  sheet.addRow([])

  const headerRow = sheet.addRow(columns.map((c) => c.header))
  headerRow.font = { bold: true }

  for (const row of rows) {
    sheet.addRow(columns.map((c) => sanitizeSpreadsheetCell(row[c.key])))
  }

  columns.forEach((col, index) => {
    const column = sheet.getColumn(index + 1)
    column.width = Math.max(col.header.length + 4, 16)
  })

  const arrayBuffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(arrayBuffer)
}
