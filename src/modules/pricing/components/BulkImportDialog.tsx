/**
 * Bulk Price List Import Dialog Component
 * Feature: 012-price-list-engine (US8: T073)
 *
 * Implements pre-flight dry-run validation, row-level error reporting,
 * and atomic batch updates for Draft price list versions.
 */

import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { UploadCloud, FileText, CheckCircle2, AlertTriangle, Download, ArrowRight } from 'lucide-react'
import { PriceExportGenerator } from '../utils/price-export-generator'
import {
  importPriceListDryRunServerFn,
  commitPriceListImportServerFn,
} from '../api/price-items.api'
import type { DryRunValidationResult } from '../services/price-import-export.service'

interface BulkImportDialogProps {
  versionId: string
  versionStatus: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onImportComplete?: () => void
}

export const BulkImportDialog: React.FC<BulkImportDialogProps> = ({
  versionId,
  versionStatus,
  open,
  onOpenChange,
  onImportComplete,
}) => {
  const [csvContent, setCsvContent] = useState('')
  const [fileName, setFileName] = useState('')
  const [dryRunResult, setDryRunResult] = useState<DryRunValidationResult | null>(null)
  const [isValidating, setIsValidating] = useState(false)
  const [isCommitting, setIsCommitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successCount, setSuccessCount] = useState<number | null>(null)

  const isDraft = versionStatus === 'DRAFT'

  const handleDownloadTemplate = () => {
    const csv = PriceExportGenerator.generateTemplateCsv()
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', 'price_list_import_template.csv')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setFileName(file.name)
    setDryRunResult(null)
    setErrorMessage(null)
    setSuccessCount(null)

    const reader = new FileReader()
    reader.onload = (event) => {
      const content = event.target?.result as string
      setCsvContent(content)
    }
    reader.readAsText(file)
  }

  const handleDryRun = async () => {
    if (!csvContent) {
      setErrorMessage('Please select a CSV file first.')
      return
    }

    setIsValidating(true)
    setErrorMessage(null)
    try {
      const res = await importPriceListDryRunServerFn({
        data: {
          versionId,
          csvContent,
        },
      })
      setDryRunResult(res)
    } catch (err: any) {
      setErrorMessage(err?.message || 'Dry-run validation failed.')
    } finally {
      setIsValidating(false)
    }
  }

  const handleCommit = async () => {
    if (!dryRunResult || !dryRunResult.canCommit) return

    setIsCommitting(true)
    setErrorMessage(null)
    try {
      const res = await commitPriceListImportServerFn({
        data: {
          versionId,
          rows: dryRunResult.parsedRows,
        },
      })
      setSuccessCount(res.importedCount)
      if (onImportComplete) {
        onImportComplete()
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Commit failed.')
    } finally {
      setIsCommitting(false)
    }
  }

  const handleReset = () => {
    setCsvContent('')
    setFileName('')
    setDryRunResult(null)
    setErrorMessage(null)
    setSuccessCount(null)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <UploadCloud className="h-5 w-5 text-primary" />
            <DialogTitle>Bulk Import Price Items</DialogTitle>
          </div>
          <DialogDescription>
            Upload a CSV spreadsheet to batch create or update items in this version.
          </DialogDescription>
        </DialogHeader>

        {!isDraft ? (
          <div className="p-4 bg-destructive/10 text-destructive rounded-lg text-xs space-y-1 my-2">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" /> Version is Locked
            </div>
            <p>
              This version is currently <span className="font-bold">{versionStatus}</span>. Under
              commercial immutability rules, bulk imports are strictly restricted to DRAFT
              versions.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-4 py-2 text-xs">
            {errorMessage && (
              <div className="p-2.5 bg-destructive/10 text-destructive rounded-md text-xs">
                {errorMessage}
              </div>
            )}

            {successCount !== null ? (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 text-emerald-800 dark:text-emerald-200 rounded-lg text-center space-y-2">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                <div className="font-semibold text-sm">Import Successfully Committed!</div>
                <p className="text-xs">
                  {successCount} price item(s) and associated quantity tiers were imported into the
                  database.
                </p>
                <Button size="sm" onClick={() => onOpenChange(false)} className="mt-2">
                  Done
                </Button>
              </div>
            ) : (
              <>
                {/* Upload & Template Bar */}
                <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
                  <div>
                    <div className="font-medium text-foreground">Need the template?</div>
                    <div className="text-muted-foreground text-[11px]">
                      Download our pre-formatted CSV template with standard column headers.
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadTemplate}
                    className="gap-1 h-7 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" /> Template
                  </Button>
                </div>

                {/* File Dropzone */}
                <div className="border-2 border-dashed rounded-lg p-6 text-center hover:bg-muted/10 transition">
                  <input
                    type="file"
                    accept=".csv"
                    onChange={handleFileChange}
                    className="hidden"
                    id="csv-file-input"
                  />
                  <label htmlFor="csv-file-input" className="cursor-pointer block space-y-2">
                    <FileText className="h-8 w-8 text-muted-foreground mx-auto" />
                    <div className="font-medium">
                      {fileName ? (
                        <span className="text-primary font-bold">{fileName}</span>
                      ) : (
                        <span>Click to choose a CSV file or drag and drop</span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Columns: product_sku, variant_sku, uom_code, unit_price, tier_min_qty,
                      tier_unit_price
                    </div>
                  </label>
                </div>

                {/* Dry Run Summary */}
                {dryRunResult && (
                  <div className="space-y-3 pt-2">
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="p-2 border rounded bg-muted/30">
                        <div className="text-muted-foreground text-[10px]">Total Rows</div>
                        <div className="font-bold text-sm">{dryRunResult.totalRows}</div>
                      </div>
                      <div className="p-2 border rounded bg-emerald-500/10">
                        <div className="text-emerald-700 dark:text-emerald-300 text-[10px]">
                          Valid Rows
                        </div>
                        <div className="font-bold text-sm text-emerald-600">
                          {dryRunResult.validRows}
                        </div>
                      </div>
                      <div className="p-2 border rounded bg-destructive/10">
                        <div className="text-destructive text-[10px]">Errors</div>
                        <div className="font-bold text-sm text-destructive">
                          {dryRunResult.invalidRows}
                        </div>
                      </div>
                    </div>

                    {dryRunResult.errors.length > 0 && (
                      <div className="border rounded-md overflow-hidden">
                        <div className="p-2 bg-muted font-medium text-destructive text-xs">
                          Validation Errors ({dryRunResult.errors.length}) — Must be resolved to commit:
                        </div>
                        <table className="w-full text-xs">
                          <thead className="bg-muted/50 text-muted-foreground">
                            <tr>
                              <th className="p-1.5 text-center w-14">Row</th>
                              <th className="p-1.5 text-left w-24">SKU</th>
                              <th className="p-1.5 text-left">Issue</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {dryRunResult.errors.map((err, idx) => (
                              <tr key={idx} className="bg-destructive/5">
                                <td className="p-1.5 text-center font-mono">{err.rowNumber}</td>
                                <td className="p-1.5 font-mono">{err.sku}</td>
                                <td className="p-1.5 text-destructive">{err.error}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0 pt-3 border-t">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {isDraft && successCount === null && (
            <>
              {!dryRunResult?.canCommit ? (
                <Button
                  size="sm"
                  onClick={handleDryRun}
                  disabled={!csvContent || isValidating}
                  className="gap-1.5"
                >
                  <ArrowRight className="h-4 w-4" />
                  {isValidating ? 'Validating Dry-Run...' : 'Validate (Dry-Run)'}
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={handleCommit}
                  disabled={isCommitting}
                  className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {isCommitting ? 'Committing Batch...' : `Commit ${dryRunResult.validRows} Rows`}
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
