/**
 * Final Post-Checkout Receipt Modal & Isolated Print Portal for /pos
 * Displays the formatted receipt using the terminal's resolved POS configuration
 * and prints ONLY the receipt via #pos-print-portal (never the cashier screen).
 */

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from '@tanstack/react-router'
import { CheckCircle2, ExternalLink, Languages, Printer, Receipt } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { PosReceiptDocument, type PosReceiptPayloadDto } from './PosReceiptDocument'
import { printPortalElement, type PosPaperSize } from '../../utils/pos-print'
import { formatPosMoney } from '../../utils/pos-format'

type ReceiptPaperFormat = Exclude<PosPaperSize, 'A4_LANDSCAPE'>

const PAPER_FORMATS: Array<{ value: ReceiptPaperFormat; labelKey: string }> = [
  { value: 'THERMAL_80MM', labelKey: 'existingAudit.paperFormats.THERMAL_80MM' },
  { value: 'THERMAL_58MM', labelKey: 'existingAudit.paperFormats.THERMAL_58MM' },
  { value: 'A4', labelKey: 'existingAudit.paperFormats.A4' },
  { value: 'A5', labelKey: 'existingAudit.paperFormats.A5' },
]

function getOrCreatePrintPortal(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  let portal = document.getElementById('pos-print-portal')
  if (!portal) {
    portal = document.createElement('div')
    portal.id = 'pos-print-portal'
    portal.className = 'hidden print:block'
    document.body.appendChild(portal)
  }
  return portal
}

export interface PosCheckoutReceiptModalData {
  invoiceId: string
  invoiceNumber: string
  totalAmount: string
  changeDue: string
  paymentStatus?: string
  printPayload: PosReceiptPayloadDto
}

export interface PosCheckoutReceiptModalProps {
  receipt: PosCheckoutReceiptModalData | null
  open: boolean
  onOpenChange: (open: boolean) => void
  autoPrint?: boolean
  onAutoPrintConsumed?: () => void
  printRequestNonce?: number
}

export const PosCheckoutReceiptModal: React.FC<PosCheckoutReceiptModalProps> = ({
  receipt,
  open,
  onOpenChange,
  autoPrint = false,
  onAutoPrintConsumed,
  printRequestNonce = 0,
}) => {
  const { t } = useTranslation('pos')
  const defaultFmt: ReceiptPaperFormat =
    receipt?.printPayload?.receiptSettings?.defaultPaperSize ?? 'THERMAL_80MM'

  const [paperSize, setPaperSize] = useState<ReceiptPaperFormat>(defaultFmt)
  const [bilingual, setBilingual] = useState<boolean>(false)
  const [qrReady, setQrReady] = useState<boolean>(false)
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null)
  const [handledNonce, setHandledNonce] = useState<number>(0)

  useEffect(() => {
    setPortalEl(getOrCreatePrintPortal())
  }, [])

  // Reset paper format and QR readiness whenever a new invoice receipt arrives
  useEffect(() => {
    if (!receipt) return
    setPaperSize(
      receipt.printPayload?.receiptSettings?.defaultPaperSize ?? 'THERMAL_80MM'
    )
    setQrReady(false)
  }, [receipt?.invoiceId, receipt?.printPayload?.receiptSettings?.defaultPaperSize])

  // Auto-print once QR image is painted
  useEffect(() => {
    if (!receipt || !autoPrint || !qrReady || !portalEl) return
    onAutoPrintConsumed?.()
    printPortalElement(paperSize, `Receipt-${receipt.invoiceNumber}`)
  }, [receipt, autoPrint, qrReady, portalEl, paperSize, onAutoPrintConsumed])

  // External print request from the /pos confirmation banner
  useEffect(() => {
    if (!receipt || !portalEl || printRequestNonce <= 0 || printRequestNonce === handledNonce) {
      return
    }
    setHandledNonce(printRequestNonce)
    printPortalElement(paperSize, `Receipt-${receipt.invoiceNumber}`)
  }, [printRequestNonce, handledNonce, receipt, portalEl, paperSize])

  const handlePrintNow = () => {
    if (!receipt) return
    printPortalElement(paperSize, `Receipt-${receipt.invoiceNumber}`)
  }

  return (
    <>
      <Dialog open={open && Boolean(receipt)} onOpenChange={onOpenChange}>
        <DialogContent className="w-[95vw] max-w-3xl max-h-[92dvh] overflow-y-auto print:hidden">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 pe-6">
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                <span>
                  {t('receipt.finalReceiptTitle', 'Final Receipt')} — {receipt?.invoiceNumber}
                </span>
              </DialogTitle>
              {receipt && (
                <div className="flex items-center gap-2">
                  <Badge variant="default" className="font-mono-numbers">
                    {formatPosMoney(receipt.totalAmount, receipt.printPayload.currency)}
                  </Badge>
                  {Number(receipt.changeDue) > 0 && (
                    <Badge variant="secondary" className="font-mono-numbers">
                      {t('existingAudit.checkoutReceipt.changePrefix', {
                        amount: formatPosMoney(receipt.changeDue, receipt.printPayload.currency),
                      })}
                    </Badge>
                  )}
                </div>
              )}
            </div>
            <DialogDescription>
              {t(
                'receipt.finalReceiptSubtitle',
                'Configured with your selected terminal receipt settings. Ready for thermal or PDF printing.'
              )}
            </DialogDescription>
          </DialogHeader>

          {/* Controls Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-y py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {PAPER_FORMATS.map((fmt) => (
                <Button
                  key={fmt.value}
                  type="button"
                  size="sm"
                  variant={paperSize === fmt.value ? 'default' : 'outline'}
                  className="h-8 text-xs"
                  onClick={() => setPaperSize(fmt.value)}
                >
                  {t(fmt.labelKey)}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                <Languages className="h-3.5 w-3.5 text-primary" />
                <span>{t('receipt.bilingualMode', 'Bilingual (AR + EN)')}</span>
                <Switch checked={bilingual} onCheckedChange={setBilingual} />
              </label>
            </div>
          </div>

          {/* Receipt Preview */}
          <div className="rounded-lg bg-muted p-4 overflow-x-auto">
            {receipt && (
              <PosReceiptDocument
                receipt={receipt.printPayload}
                paperSize={paperSize}
                bilingual={bilingual}
              />
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
            {receipt ? (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/pos/receipt/$invoiceId" params={{ invoiceId: receipt.invoiceId }}>
                  <ExternalLink className="h-3.5 w-3.5 me-1.5" />
                  {t('receipt.openFullPage', 'Open Full Receipt & Audit Log')}
                </Link>
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                <Receipt className="h-4 w-4 me-1.5" />
                {t('receipt.newSale', 'New Sale / Close')}
              </Button>
              <Button type="button" onClick={handlePrintNow}>
                <Printer className="h-4 w-4 me-1.5" />
                {t('receipt.printReceipt', 'Print / Save PDF')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dedicated Isolated Print Portal (always mounted for lastReceipt so banner Print works too) */}
      {receipt &&
        portalEl &&
        createPortal(
          <PosReceiptDocument
            receipt={receipt.printPayload}
            paperSize={paperSize}
            bilingual={bilingual}
            onQrReady={() => setQrReady(true)}
          />,
          portalEl
        )}
    </>
  )
}
