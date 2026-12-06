import React, { useEffect, useState } from 'react'
import { Printer, RotateCcw, CheckCircle2, History, Languages, FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { reprintPOSReceiptServerFn } from '../api/pos-checkout.api'
import { PosReceiptDocument, type PosReceiptPayloadDto } from './receipt/PosReceiptDocument'
import { printWithPageSize, type PosPaperSize } from '../utils/pos-print'

export interface ReceiptPrintLogEntry {
  id: string
  printType: string
  copyCount: number
  printerName?: string | null
  printedByName?: string
  printedAt: string
  printStatus: string
}

export interface InvoiceReceiptPreviewProps {
  invoiceId: string
  receiptPayload: PosReceiptPayloadDto
  printLogs?: ReceiptPrintLogEntry[]
  onReprinted?: () => void
}

type ReceiptPaperFormat = Exclude<PosPaperSize, 'A4_LANDSCAPE'>

const PAPER_FORMATS: Array<{ value: ReceiptPaperFormat; labelKey: string }> = [
  { value: 'THERMAL_80MM', labelKey: 'existingAudit.paperFormats.THERMAL_80MM' },
  { value: 'THERMAL_58MM', labelKey: 'existingAudit.paperFormats.THERMAL_58MM' },
  { value: 'A4', labelKey: 'existingAudit.paperFormats.A4' },
  { value: 'A5', labelKey: 'existingAudit.paperFormats.A5' },
]

export function InvoiceReceiptPreview({
  invoiceId,
  receiptPayload,
  printLogs = [],
  onReprinted,
}: InvoiceReceiptPreviewProps) {
  const { t, i18n } = useTranslation('pos')
  const isAr = i18n.language.startsWith('ar')
  const defaultFmt: ReceiptPaperFormat =
    receiptPayload.receiptSettings?.defaultPaperSize ?? 'THERMAL_80MM'

  const [paperSize, setPaperSize] = useState<ReceiptPaperFormat>(defaultFmt)
  const [bilingual, setBilingual] = useState<boolean>(false)
  const [forceReprintWatermark, setForceReprintWatermark] = useState<boolean>(
    Boolean(receiptPayload.isReprint)
  )
  const [reprinting, setReprinting] = useState(false)
  const [reprintMessage, setReprintMessage] = useState<string | null>(null)

  useEffect(() => {
    if (receiptPayload.receiptSettings?.defaultPaperSize) {
      setPaperSize(receiptPayload.receiptSettings.defaultPaperSize)
    }
  }, [receiptPayload.receiptSettings?.defaultPaperSize])

  const handleBrowserPrint = () => {
    printWithPageSize(paperSize, `Receipt-${receiptPayload.receiptNumber}`)
  }

  const handleAuditReprint = async () => {
    setReprinting(true)
    setReprintMessage(null)
    try {
      const log = await reprintPOSReceiptServerFn({
        data: { invoiceId, copyCount: 1, printerName: paperSize },
      })
      setForceReprintWatermark(true)
      setReprintMessage(
        t('existingAudit.receiptPreview.loggedReprint', {
          id: log.printLogId,
          time: new Date(log.printedAt).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US'),
        })
      )
      onReprinted?.()
      window.requestAnimationFrame(() => {
        printWithPageSize(paperSize, `Receipt-${receiptPayload.receiptNumber}-COPY`)
      })
    } catch (err) {
      setReprintMessage(
        err instanceof Error ? err.message : t('existingAudit.receiptPreview.reprintFailed')
      )
    } finally {
      setReprinting(false)
    }
  }

  const reprintCount = printLogs.filter((l) => l.printType === 'REPRINT').length

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 print:block print:gap-0">
      <div
        className={`${
          paperSize === 'A4' || paperSize === 'A5' ? 'lg:col-span-9' : 'lg:col-span-8'
        } flex justify-center print:block print:w-full`}
      >
        <PosReceiptDocument
          receipt={receiptPayload}
          paperSize={paperSize}
          bilingual={bilingual}
          isReprint={forceReprintWatermark || reprintCount > 0}
          reprintCopyNumber={reprintCount > 0 ? reprintCount : undefined}
        />
      </div>

      <div
        className={`${
          paperSize === 'A4' || paperSize === 'A5' ? 'lg:col-span-3' : 'lg:col-span-4'
        } space-y-4 print:hidden`}
      >
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              {t('receipt.formatAndPrint', 'Format & Print Options')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                {t('receipt.paperFormat', 'Paper Format')}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {PAPER_FORMATS.map((fmt) => (
                  <Button
                    key={fmt.value}
                    type="button"
                    size="sm"
                    variant={paperSize === fmt.value ? 'default' : 'outline'}
                    className="h-8 text-xs justify-start"
                    onClick={() => setPaperSize(fmt.value)}
                  >
                    {t(fmt.labelKey)}
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-md border p-2.5">
              <div className="flex items-center gap-2 text-xs">
                <Languages className="h-4 w-4 text-primary" />
                <span>{t('receipt.bilingualMode', 'Bilingual (AR + EN)')}</span>
              </div>
              <Switch checked={bilingual} onCheckedChange={setBilingual} />
            </div>

            <div className="space-y-2 pt-1">
              <Button className="w-full" onClick={handleBrowserPrint}>
                <Printer className="h-4 w-4 me-2" />
                {t('receipt.printReceipt', 'Print / Save PDF')}
              </Button>
              <Button
                variant="outline"
                className="w-full"
                disabled={reprinting}
                onClick={handleAuditReprint}
              >
                <RotateCcw className="h-4 w-4 me-2" />
                {reprinting
                  ? t('receipt.loggingReprint', 'Logging Reprint...')
                  : t('receipt.reprintAudited', 'Reprint (Audited Copy)')}
              </Button>
              {reprintMessage && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-600 pt-1">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{reprintMessage}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <History className="h-4 w-4" />
              {t('receipt.printAuditLog', 'Print Audit Log')} ({printLogs.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {printLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t('receipt.noPrintLogs', 'No print logs recorded yet.')}
              </p>
            ) : (
              printLogs.map((log) => (
                <div key={log.id} className="rounded border p-2 text-xs space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{log.printType}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {log.printStatus}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">
                    {t('existingAudit.receiptPreview.printedBy', {
                      name: log.printedByName || t('existingAudit.receiptPreview.cashierFallback'),
                      date: new Date(log.printedAt).toLocaleString(isAr ? 'ar-EG' : 'en-US'),
                    })}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
