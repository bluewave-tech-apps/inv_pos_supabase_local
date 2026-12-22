import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Upload,
  FileText,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Download,
  ArrowRight,
  RefreshCw,
  Layers,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  useValidateImportFile,
  useExecuteImport,
} from '../hooks/useImportExport'
import type { DryRunValidationResultDto } from '../types/products.types'
import {
  type CsvLanguage,
  buildCatalogImportTemplateCsv,
} from '../utils/csv-headers'
import { CsvLanguageToggle } from './CsvLanguageToggle'

interface BulkImportWizardProps {
  onSuccess?: () => void
}

export function BulkImportWizard({ onSuccess }: BulkImportWizardProps) {
  const { t, i18n } = useTranslation()
  const validateMutation = useValidateImportFile()
  const executeMutation = useExecuteImport()

  const [templateLanguage, setTemplateLanguage] = useState<CsvLanguage>(() =>
    i18n.language?.startsWith('ar') ? 'ar' : 'en',
  )

  const [csvContent, setCsvContent] = useState<string>('')
  const [fileName, setFileName] = useState<string>('')
  const [dryRunResult, setDryRunResult] = useState<DryRunValidationResultDto | null>(null)
  const [filterOnlyErrors, setFilterOnlyErrors] = useState(false)
  const [autoActivate, setAutoActivate] = useState(false)
  const [importCompleted, setImportCompleted] = useState<{ count: number; duration: number } | null>(null)
  const [generalError, setGeneralError] = useState<string | null>(null)

  const handleDownloadTemplate = () => {
    const template = buildCatalogImportTemplateCsv(templateLanguage)

    const blob = new Blob([template], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    try {
      const link = document.createElement('a')
      link.href = url
      link.setAttribute(
        'download',
        `catalog_import_template_${templateLanguage}.csv`,
      )
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setFileName(file.name)
    setGeneralError(null)
    setImportCompleted(null)

    const reader = new FileReader()
    reader.onload = async (event) => {
      const text = event.target?.result as string
      setCsvContent(text)
      try {
        const result = await validateMutation.mutateAsync({ csvContent: text })
        setDryRunResult(result)
      } catch (err: any) {
        setGeneralError(err?.message || t('products.bulkImport.errAnalyze'))
      }
    }
    reader.readAsText(file, 'UTF-8')
  }

  const handleExecute = async () => {
    if (!dryRunResult) return
    setGeneralError(null)

    const validRows = dryRunResult.previewRows.filter((r) => r.isValid)
    if (validRows.length === 0) {
      setGeneralError(t('products.bulkImport.errNoValidRows'))
      return
    }

    try {
      const summary = await executeMutation.mutateAsync({
        rows: validRows.map((r) => ({
          productCode: r.productCode,
          name: r.name,
          nameAr: r.nameAr,
          categoryCode: r.categoryCode,
          brandCode: r.brandCode,
          productType: r.productType,
          primarySku: r.primarySku,
          baseUomCode: r.baseUomCode,
        })),
        autoActivate,
      })

      setImportCompleted({ count: summary.createdCount, duration: summary.durationMs })
      if (onSuccess) onSuccess()
    } catch (err: any) {
      setGeneralError(err?.message || t('products.bulkImport.errExecute'))
    }
  }

  const handleReset = () => {
    setCsvContent('')
    setFileName('')
    setDryRunResult(null)
    setImportCompleted(null)
    setGeneralError(null)
  }

  const displayedRows = dryRunResult
    ? filterOnlyErrors
      ? dryRunResult.previewRows.filter((r) => !r.isValid)
      : dryRunResult.previewRows
    : []

  return (
    <div className="space-y-6">
      {/* Template Helper */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border bg-muted/20 p-4">
        <div>
          <h4 className="text-sm font-semibold text-foreground">{t('products.bulkImport.templateTitle')}</h4>
          <p className="text-xs text-muted-foreground">
            {t('products.importExportPage.templateLanguageHint')}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <CsvLanguageToggle
            id="import-template-language-toggle"
            value={templateLanguage}
            onChange={setTemplateLanguage}
          />
          <Button variant="outline" size="sm" onClick={handleDownloadTemplate} className="gap-2">
            <Download className="h-4 w-4" />
            {t('products.bulkImport.downloadTemplate')}
          </Button>
        </div>
      </div>

      {generalError && (
        <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{generalError}</span>
        </div>
      )}

      {/* Success State */}
      {importCompleted && (
        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-6 text-center space-y-3">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h3 className="text-lg font-bold text-emerald-900 dark:text-emerald-300">
            {t('products.bulkImport.completedTitle')}
          </h3>
          <p className="text-sm text-emerald-800 dark:text-emerald-400">
            {t('products.bulkImport.completedDesc', {
              count: importCompleted.count,
              duration: importCompleted.duration,
            })}
          </p>
          <div className="pt-2">
            <Button size="sm" onClick={handleReset}>
              {t('products.bulkImport.importAnother')}
            </Button>
          </div>
        </div>
      )}

      {/* Step 1: File Drop Zone */}
      {!dryRunResult && !importCompleted && (
        <div className="rounded-lg border-2 border-dashed p-12 text-center hover:bg-muted/10 transition-colors">
          <Upload className="mx-auto h-12 w-12 text-muted-foreground/60" />
          <h3 className="mt-4 text-base font-semibold">{t('products.bulkImport.dropzoneTitle')}</h3>
          <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
            {t('products.bulkImport.dropzoneDesc')}
          </p>

          <div className="mt-6">
            <label htmlFor="csv-upload">
              <Button asChild size="sm" disabled={validateMutation.isPending}>
                <span className="cursor-pointer">
                  {validateMutation.isPending
                    ? t('products.bulkImport.validating')
                    : t('products.bulkImport.selectCsv')}
                </span>
              </Button>
            </label>
            <input
              id="csv-upload"
              type="file"
              accept=".csv"
              className="hidden"
              onChange={handleFileUpload}
            />
          </div>
        </div>
      )}

      {/* Step 2: Dry Run Results & Review */}
      {dryRunResult && !importCompleted && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-4">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                <h3 className="text-base font-bold">{fileName}</h3>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('products.bulkImport.dryRunComplete')}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={handleReset}>
                {t('products.common.reset')}
              </Button>
              <Button
                size="sm"
                onClick={handleExecute}
                disabled={dryRunResult.validRowsCount === 0 || executeMutation.isPending}
                className="gap-2"
              >
                {executeMutation.isPending ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    {t('products.bulkImport.importing')}
                  </>
                ) : (
                  <>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                    {t('products.bulkImport.commitImportBtn', { count: dryRunResult.validRowsCount })}
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Metrics */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border bg-card p-3 text-center">
              <span className="text-xs text-muted-foreground block">{t('products.bulkImport.totalRecords')}</span>
              <span className="text-xl font-bold">{dryRunResult.totalRows}</span>
            </div>
            <div className="rounded-lg border bg-card p-3 text-center">
              <span className="text-xs text-muted-foreground block">{t('products.bulkImport.validReady')}</span>
              <span className="text-xl font-bold text-emerald-600">{dryRunResult.validRowsCount}</span>
            </div>
            <div className="rounded-lg border bg-card p-3 text-center">
              <span className="text-xs text-muted-foreground block">{t('products.bulkImport.errorsCount')}</span>
              <span className="text-xl font-bold text-destructive">
                {dryRunResult.invalidRowsCount}
              </span>
            </div>
          </div>

          {/* Options & Filter */}
          <div className="flex items-center justify-between gap-4 flex-wrap bg-muted/20 p-3 rounded-lg border text-xs">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="auto-activate-check"
                checked={autoActivate}
                onChange={(e) => setAutoActivate(e.target.checked)}
                className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
              />
              <label htmlFor="auto-activate-check" className="font-medium cursor-pointer">
                {t('products.bulkImport.autoActivateLabel')}
              </label>
            </div>

            {dryRunResult.invalidRowsCount > 0 && (
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="filter-errors-check"
                  checked={filterOnlyErrors}
                  onChange={(e) => setFilterOnlyErrors(e.target.checked)}
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                />
                <label htmlFor="filter-errors-check" className="font-medium text-destructive cursor-pointer">
                  {t('products.bulkImport.filterErrorsOnly', { count: dryRunResult.invalidRowsCount })}
                </label>
              </div>
            )}
          </div>

          {/* Preview Table */}
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-start text-xs">
              <thead className="border-b bg-muted/50 font-medium text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-center w-14">{t('products.bulkImport.colLine')}</th>
                  <th className="px-3 py-2">{t('products.bulkImport.colStatus')}</th>
                  <th className="px-3 py-2">{t('products.bulkImport.colProductCode')}</th>
                  <th className="px-3 py-2">{t('products.bulkImport.colName')}</th>
                  <th className="px-3 py-2">{t('products.bulkImport.colCategory')}</th>
                  <th className="px-3 py-2">{t('products.bulkImport.colPrimarySku')}</th>
                  <th className="px-3 py-2">{t('products.bulkImport.colBaseUom')}</th>
                  <th className="px-3 py-2">{t('products.bulkImport.colValidationErrors')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {displayedRows.map((row) => (
                  <tr
                    key={row.rowNumber}
                    className={row.isValid ? 'bg-background hover:bg-muted/20' : 'bg-destructive/5 hover:bg-destructive/10'}
                  >
                    <td className="px-3 py-2 text-center font-mono text-muted-foreground">
                      {row.rowNumber}
                    </td>
                    <td className="px-3 py-2">
                      {row.isValid ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 text-emerald-600 px-2 py-0.5 text-[10px] font-semibold">
                          <CheckCircle2 className="h-3 w-3" /> {t('products.bulkImport.validBadge')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 text-destructive px-2 py-0.5 text-[10px] font-semibold">
                          <XCircle className="h-3 w-3" /> {t('products.bulkImport.errorBadge')}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono font-medium">{row.productCode || '—'}</td>
                    <td className="px-3 py-2">{row.name || '—'}</td>
                    <td className="px-3 py-2 font-mono">{row.categoryCode || '—'}</td>
                    <td className="px-3 py-2 font-mono">{row.primarySku || '—'}</td>
                    <td className="px-3 py-2 font-mono">{row.baseUomCode || '—'}</td>
                    <td className="px-3 py-2">
                      {row.errors.length > 0 ? (
                        <ul className="list-disc list-inside text-destructive space-y-0.5">
                          {row.errors.map((err, i) => (
                            <li key={i}>{err}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-muted-foreground">{t('products.common.none')}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
