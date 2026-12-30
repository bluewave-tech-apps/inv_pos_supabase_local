/**
 * Product Exchange Dialog and Differential Settlement Modal
 * Feature: 010-transactions-management (US5: T043)
 */

import { AlertCircle, ArrowLeftRight, DollarSign, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatLocaleCurrency } from '@/lib/i18n/format'
import { calculateExchangeNetDifference } from '@/modules/transactions/utils/currency-math'

interface ReplacementItemDraft {
  inventoryItemId: string
  warehouseId: string
  quantity: string
  unitOfMeasureId: string
  unitPrice: string
  discountAmount: string
  taxAmount: string
}

interface ProductExchangeModalProps {
  isOpen: boolean
  onClose: () => void
  defaultWarehouseId?: string
  defaultUnitOfMeasureId?: string
  currencyCode?: string
  salesReturn: {
    id: string
    returnNumber: string
    totalRefundAmount: string
    branchId: string
    warehouseId?: string
  } | null
  onExchangeComplete: (payload: {
    salesReturnId: string
    branchId: string
    replacementItems: ReplacementItemDraft[]
    paymentMethodForSurplus?: 'CASH' | 'CARD'
    refundMethodForExcessCredit?: 'CASH' | 'STORE_CREDIT'
    idempotencyKey: string
  }) => Promise<void>
}

export function ProductExchangeModal({
  isOpen,
  onClose,
  defaultWarehouseId = '',
  defaultUnitOfMeasureId = '',
  currencyCode = 'EGP',
  salesReturn,
  onExchangeComplete,
}: ProductExchangeModalProps) {
  const { t, i18n } = useTranslation('returns')

  const createEmptyLine = (whId: string, uomId: string): ReplacementItemDraft => ({
    inventoryItemId: '',
    warehouseId: whId,
    quantity: '1',
    unitOfMeasureId: uomId,
    unitPrice: '0.00',
    discountAmount: '0.00',
    taxAmount: '0.00',
  })

  const initialWhId = salesReturn?.warehouseId || defaultWarehouseId

  const [replacementItems, setReplacementItems] = useState<ReplacementItemDraft[]>([
    createEmptyLine(initialWhId, defaultUnitOfMeasureId),
  ])
  const [paymentMethodForSurplus, setPaymentMethodForSurplus] = useState<'CASH' | 'CARD'>('CASH')
  const [refundMethodForExcessCredit, setRefundMethodForExcessCredit] = useState<
    'CASH' | 'STORE_CREDIT'
  >('STORE_CREDIT')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      setReplacementItems([createEmptyLine(salesReturn?.warehouseId || defaultWarehouseId, defaultUnitOfMeasureId)])
      setErrorMsg(null)
    }
  }, [isOpen, salesReturn?.id, salesReturn?.warehouseId, defaultWarehouseId, defaultUnitOfMeasureId])

  if (!isOpen || !salesReturn) return null

  const updateItemField = (
    idx: number,
    patch: Partial<ReplacementItemDraft>,
  ) => {
    setReplacementItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    )
  }

  const replacementTotal = replacementItems.reduce((acc, item) => {
    const qty = Number(item.quantity) || 0
    const price = Number(item.unitPrice) || 0
    const disc = Number(item.discountAmount) || 0
    const tax = Number(item.taxAmount) || 0
    return acc + (qty * price - disc + tax)
  }, 0)

  const netDiffStr = calculateExchangeNetDifference(
    replacementTotal.toFixed(4),
    salesReturn.totalRefundAmount,
  )
  const netDiff = Number(netDiffStr)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setIsSubmitting(true)
    try {
      await onExchangeComplete({
        salesReturnId: salesReturn.id,
        branchId: salesReturn.branchId,
        replacementItems,
        paymentMethodForSurplus: netDiff > 0 ? paymentMethodForSurplus : undefined,
        refundMethodForExcessCredit: netDiff < 0 ? refundMethodForExcessCredit : undefined,
        idempotencyKey: `EX-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      })
      onClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('exchangeModal.submitError')
      setErrorMsg(msg)
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-border bg-card text-foreground p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-bold text-foreground">
              {t('exchangeModal.title', { returnNumber: salesReturn.returnNumber })}
            </h3>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            {t('exchangeModal.close')}
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase text-muted-foreground">
                {t('exchangeModal.replacementItems')}
              </h4>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setReplacementItems((prev) => [
                    ...prev,
                    createEmptyLine(initialWhId, defaultUnitOfMeasureId),
                  ])
                }
                className="h-7 text-xs"
              >
                <Plus className="h-3.5 w-3.5 me-1" /> {t('exchangeModal.addItem')}
              </Button>
            </div>

            {replacementItems.map((item, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 rounded-lg border border-border p-2.5"
              >
                <div className="col-span-12 sm:col-span-3">
                  <label className="block text-[11px] font-medium text-muted-foreground">
                    {t('exchangeModal.itemIdLabel')}
                  </label>
                  <Input
                    type="text"
                    required
                    value={item.inventoryItemId}
                    onChange={(e) => updateItemField(idx, { inventoryItemId: e.target.value })}
                    className="mt-0.5 h-8 text-xs"
                  />
                </div>
                <div className="col-span-6 sm:col-span-2">
                  <label className="block text-[11px] font-medium text-muted-foreground">
                    {t('exchangeModal.warehouseIdLabel')}
                  </label>
                  <Input
                    type="text"
                    required
                    value={item.warehouseId}
                    onChange={(e) => updateItemField(idx, { warehouseId: e.target.value })}
                    className="mt-0.5 h-8 text-xs"
                  />
                </div>
                <div className="col-span-6 sm:col-span-2">
                  <label className="block text-[11px] font-medium text-muted-foreground">
                    {t('exchangeModal.uomIdLabel')}
                  </label>
                  <Input
                    type="text"
                    required
                    value={item.unitOfMeasureId}
                    onChange={(e) => updateItemField(idx, { unitOfMeasureId: e.target.value })}
                    className="mt-0.5 h-8 text-xs"
                  />
                </div>
                <div className="col-span-5 sm:col-span-2">
                  <label className="block text-[11px] font-medium text-muted-foreground">
                    {t('exchangeModal.qtyLabel')}
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={item.quantity}
                    onChange={(e) => updateItemField(idx, { quantity: e.target.value })}
                    className="mt-0.5 h-8 text-xs"
                  />
                </div>
                <div className="col-span-5 sm:col-span-2">
                  <label className="block text-[11px] font-medium text-muted-foreground">
                    {t('exchangeModal.unitPriceLabel')}
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={item.unitPrice}
                    onChange={(e) => updateItemField(idx, { unitPrice: e.target.value })}
                    className="mt-0.5 h-8 text-xs"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 flex items-end justify-end">
                  {replacementItems.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('exchangeModal.removeItem')}
                      onClick={() =>
                        setReplacementItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="h-8 w-8 text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg bg-muted/50 border border-border p-4">
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">{t('exchangeModal.returnCredit')}</p>
                <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatLocaleCurrency(
                    salesReturn.totalRefundAmount,
                    currencyCode,
                    i18n.language,
                  )}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {t('exchangeModal.replacementTotal')}
                </p>
                <p className="font-semibold text-foreground">
                  {formatLocaleCurrency(replacementTotal, currencyCode, i18n.language)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('exchangeModal.netDifference')}</p>
                <p
                  className={`font-bold ${
                    netDiff > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : netDiff < 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-foreground'
                  }`}
                >
                  {netDiff > 0
                    ? t('exchangeModal.collectDiff', {
                        amount: formatLocaleCurrency(netDiff, currencyCode, i18n.language),
                      })
                    : netDiff < 0
                      ? t('exchangeModal.refundDiff', {
                          amount: formatLocaleCurrency(
                            Math.abs(netDiff),
                            currencyCode,
                            i18n.language,
                          ),
                        })
                      : t('exchangeModal.evenExchange', {
                          amount: formatLocaleCurrency(0, currencyCode, i18n.language),
                        })}
                </p>
              </div>
            </div>

            {netDiff > 0 && (
              <div className="mt-3 border-t border-border pt-3">
                <label className="block text-xs font-medium text-foreground">
                  {t('exchangeModal.surplusMethodLabel')}
                </label>
                <select
                  value={paymentMethodForSurplus}
                  onChange={(e) => setPaymentMethodForSurplus(e.target.value as 'CASH' | 'CARD')}
                  className="mt-1 rounded border border-border bg-background px-3 py-1.5 text-xs"
                >
                  <option value="CASH">{t('exchangeModal.cash')}</option>
                  <option value="CARD">{t('exchangeModal.card')}</option>
                </select>
              </div>
            )}

            {netDiff < 0 && (
              <div className="mt-3 border-t border-border pt-3">
                <label className="block text-xs font-medium text-foreground">
                  {t('exchangeModal.excessCreditLabel')}
                </label>
                <select
                  value={refundMethodForExcessCredit}
                  onChange={(e) =>
                    setRefundMethodForExcessCredit(e.target.value as 'CASH' | 'STORE_CREDIT')
                  }
                  className="mt-1 rounded border border-border bg-background px-3 py-1.5 text-xs"
                >
                  <option value="STORE_CREDIT">{t('exchangeModal.issueStoreCredit')}</option>
                  <option value="CASH">{t('exchangeModal.cashRefund')}</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('exchangeModal.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              <DollarSign className="h-4 w-4 me-1.5" />
              {isSubmitting ? t('exchangeModal.processing') : t('exchangeModal.complete')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
