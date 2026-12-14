/**
 * Invoice Search, Condition Selector & Return Item Wizard
 * Feature: 010-transactions-management (US4: T038)
 */

import { RotateCcw, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatLocaleNumber } from '@/lib/i18n/format'
import type { ReturnCondition, ReturnDisposition } from '../schemas/returns.schema'

export interface ReturnWizardInvoice {
  id: string
  invoiceNumber: string
  branchId: string
  warehouseId: string
  customerName: string
  lines: Array<{
    id: string
    inventoryItemId: string
    itemName: string
    itemSku: string
    warehouseId: string
    quantity: string
    returnedQuantity: string
    returnableQuantity: string
    unitPrice: string
    isGiftLine?: boolean
  }>
}

export interface ReturnWizardSubmitPayload {
  salesInvoiceId: string
  branchId: string
  refundMode: 'STORE_CREDIT' | 'CASH_REFUND' | 'BANK_REFUND' | 'REPLACE_EXCHANGE'
  lines: Array<{
    salesInvoiceLineId: string
    inventoryItemId: string
    quantity: string
    condition: ReturnCondition
    disposition: ReturnDisposition
    destinationWarehouseId: string
    reasonNotes?: string
  }>
}

interface ReturnItemWizardProps {
  invoice: ReturnWizardInvoice
  isSubmitting: boolean
  onSubmitReturn: (payload: ReturnWizardSubmitPayload) => Promise<void>
}

export function ReturnItemWizard({
  invoice,
  isSubmitting,
  onSubmitReturn,
}: ReturnItemWizardProps) {
  const { t, i18n } = useTranslation('returns')
  const [refundMode, setRefundMode] = useState<
    'STORE_CREDIT' | 'CASH_REFUND' | 'BANK_REFUND' | 'REPLACE_EXCHANGE'
  >('STORE_CREDIT')

  const [selectedLines, setSelectedLines] = useState<
    Record<
      string,
      {
        returnQty: string
        condition: ReturnCondition
        disposition: ReturnDisposition
        reasonNotes: string
      }
    >
  >({})

  useEffect(() => {
    setSelectedLines({})
  }, [invoice.id])

  const updateLineState = (
    lineId: string,
    patch: Partial<{
      returnQty: string
      condition: ReturnCondition
      disposition: ReturnDisposition
      reasonNotes: string
    }>,
  ) => {
    setSelectedLines((prev) => {
      const cur = prev[lineId] || {
        returnQty: '0',
        condition: 'GOOD' as ReturnCondition,
        disposition: 'RESTOCK_SELLABLE' as ReturnDisposition,
        reasonNotes: '',
      }
      const next = { ...cur, ...patch }
      if (next.condition !== 'GOOD' && next.disposition === 'RESTOCK_SELLABLE') {
        next.disposition =
          next.condition === 'QUARANTINE' || next.condition === 'EXPIRED'
            ? 'MOVE_TO_QUARANTINE'
            : 'RESTOCK_DAMAGED'
      }
      return { ...prev, [lineId]: next }
    })
  }

  const hasQuantityOverflow = invoice.lines.some((line) => {
    const qty = Number(selectedLines[line.id]?.returnQty || '0')
    const maxReturnable = Number(line.returnableQuantity)
    return qty > maxReturnable || qty < 0
  })

  const activeReturnLines = invoice.lines
    .map((line) => {
      const st = selectedLines[line.id]
      const qty = Number(st?.returnQty || '0')
      const maxReturnable = Number(line.returnableQuantity)
      if (qty <= 0 || qty > maxReturnable) return null
      return {
        salesInvoiceLineId: line.id,
        inventoryItemId: line.inventoryItemId,
        quantity: st.returnQty,
        condition: st.condition,
        disposition: st.disposition,
        destinationWarehouseId: line.warehouseId || invoice.warehouseId,
        reasonNotes: st.reasonNotes || undefined,
      }
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)

  return (
    <Card>
      <CardHeader className="border-b">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-primary" />
            {t('wizard.title', { invoiceNumber: invoice.invoiceNumber })}
          </CardTitle>
          <Badge variant="outline">
            {t('wizard.customerBadge', { customerName: invoice.customerName })}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-4">
        <div className="space-y-3">
          {invoice.lines.map((line) => {
            const st = selectedLines[line.id] || {
              returnQty: '0',
              condition: 'GOOD' as ReturnCondition,
              disposition: 'RESTOCK_SELLABLE' as ReturnDisposition,
              reasonNotes: '',
            }
            const maxReturnable = Number(line.returnableQuantity)
            const currentQty = Number(st.returnQty || '0')
            const exceedsMax = currentQty > maxReturnable

            return (
              <div
                key={line.id}
                className="p-3 rounded-lg border bg-muted/20 grid grid-cols-12 gap-3 items-end"
              >
                <div className="col-span-12 md:col-span-3">
                  <div className="font-medium text-xs flex items-center gap-1.5">
                    <span>{line.itemName}</span>
                    {line.isGiftLine && (
                      <Badge variant="secondary" className="text-[9px] py-0 px-1">
                        {t('wizard.freeGift')}
                      </Badge>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground">
                    {t('wizard.soldMeta', {
                      sku: line.itemSku,
                      sold: formatLocaleNumber(line.quantity, i18n.language, {
                        maximumFractionDigits: 0,
                      }),
                    })}{' '}
                    <strong>
                      {formatLocaleNumber(maxReturnable, i18n.language, {
                        maximumFractionDigits: 0,
                      })}
                    </strong>
                  </div>
                </div>

                <div className="col-span-6 md:col-span-2">
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    {t('wizard.returnQtyLabel', {
                      max: formatLocaleNumber(maxReturnable, i18n.language, {
                        maximumFractionDigits: 0,
                      }),
                    })}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    max={maxReturnable}
                    step="1"
                    disabled={maxReturnable <= 0}
                    value={st.returnQty}
                    onChange={(e) => updateLineState(line.id, { returnQty: e.target.value })}
                    className="h-8 text-xs"
                  />
                  {exceedsMax && (
                    <p className="text-[10px] text-destructive mt-1">
                      {t('wizard.qtyExceedsError', {
                        max: formatLocaleNumber(maxReturnable, i18n.language, {
                          maximumFractionDigits: 0,
                        }),
                      })}
                    </p>
                  )}
                </div>

                <div className="col-span-6 md:col-span-2">
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    {t('wizard.conditionLabel')}
                  </label>
                  <select
                    value={st.condition}
                    onChange={(e) =>
                      updateLineState(line.id, {
                        condition: e.target.value as ReturnCondition,
                      })
                    }
                    className="w-full h-8 rounded border border-border bg-background px-2 text-xs"
                  >
                    <option value="GOOD">{t('conditions.GOOD')}</option>
                    <option value="DAMAGED">{t('conditions.DAMAGED')}</option>
                    <option value="DEFECTIVE">{t('conditions.DEFECTIVE')}</option>
                    <option value="QUARANTINE">{t('conditions.QUARANTINE')}</option>
                    <option value="EXPIRED">{t('conditions.EXPIRED')}</option>
                    <option value="MISSING_PARTS">{t('conditions.MISSING_PARTS')}</option>
                  </select>
                </div>

                <div className="col-span-6 md:col-span-3">
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    {t('wizard.dispositionLabel')}
                  </label>
                  <select
                    value={st.disposition}
                    onChange={(e) =>
                      updateLineState(line.id, {
                        disposition: e.target.value as ReturnDisposition,
                      })
                    }
                    className="w-full h-8 rounded border border-border bg-background px-2 text-xs"
                  >
                    {st.condition === 'GOOD' && (
                      <option value="RESTOCK_SELLABLE">{t('dispositions.RESTOCK_SELLABLE')}</option>
                    )}
                    <option value="RESTOCK_DAMAGED">{t('dispositions.RESTOCK_DAMAGED')}</option>
                    <option value="MOVE_TO_QUARANTINE">
                      {t('dispositions.MOVE_TO_QUARANTINE')}
                    </option>
                    <option value="RETURN_TO_SUPPLIER">
                      {t('dispositions.RETURN_TO_SUPPLIER')}
                    </option>
                    <option value="WRITE_OFF_PENDING">{t('dispositions.WRITE_OFF_PENDING')}</option>
                    <option value="SCRAP_AFTER_APPROVAL">
                      {t('dispositions.SCRAP_AFTER_APPROVAL')}
                    </option>
                  </select>
                </div>

                <div className="col-span-6 md:col-span-2">
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    {t('wizard.reasonLabel')}
                  </label>
                  <Input
                    placeholder={t('wizard.reasonPlaceholder')}
                    value={st.reasonNotes}
                    onChange={(e) => updateLineState(line.id, { reasonNotes: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-4 border-t">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium">{t('wizard.settlementModeLabel')}</label>
            <select
              value={refundMode}
              onChange={(e) =>
                setRefundMode(
                  e.target.value as
                    | 'STORE_CREDIT'
                    | 'CASH_REFUND'
                    | 'BANK_REFUND'
                    | 'REPLACE_EXCHANGE',
                )
              }
              className="h-9 rounded-md border border-border bg-background px-3 text-xs"
            >
              <option value="STORE_CREDIT">{t('refundModes.STORE_CREDIT')}</option>
              <option value="CASH_REFUND">{t('refundModes.CASH_REFUND')}</option>
              <option value="BANK_REFUND">{t('refundModes.BANK_REFUND')}</option>
              <option value="REPLACE_EXCHANGE">{t('refundModes.REPLACE_EXCHANGE')}</option>
            </select>
          </div>

          <Button
            disabled={isSubmitting || hasQuantityOverflow || activeReturnLines.length === 0}
            onClick={() =>
              void onSubmitReturn({
                salesInvoiceId: invoice.id,
                branchId: invoice.branchId,
                refundMode,
                lines: activeReturnLines,
              })
            }
          >
            <ShieldCheck className="w-4 h-4 me-1.5" />
            {isSubmitting ? t('wizard.posting') : t('wizard.submit')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
