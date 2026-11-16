import React, { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import Decimal from 'decimal.js'
import { AlertTriangle, FileSearch, Send, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  useCreateRefund,
  useEligibleInvoiceLookup,
  useRefundReasons,
} from '../../api/useRefunds'
import { useRefundDraftStore } from '../../stores/refund-draft.store'
import { RefundCalculationSummary } from '../blocks/RefundCalculationSummary'
import type { RefundType, ReturnProductCondition } from '../../types/refund.types'

interface ManualLineDraft {
  id: string
  productId: string
  inventoryItemId: string
  unitId: string
  quantity: string
  manualUnitPrice: string
  condition: ReturnProductCondition
}

export function CreateRefundPage() {
  const { t, i18n } = useTranslation('refunds')
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')
  const [lookupKey, setLookupKey] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [salesOrderId, setSalesOrderId] = useState('')
  const [manualBranchId, setManualBranchId] = useState('1')
  const [manualLines, setManualLines] = useState<ManualLineDraft[]>([
    {
      id: 'man-1',
      productId: '',
      inventoryItemId: '',
      unitId: '1',
      quantity: '1',
      manualUnitPrice: '0.00',
      condition: 'GOOD',
    },
  ])

  const {
    refundType,
    reasonId,
    notes,
    isWithoutInvoice,
    hasPolicyOverride,
    overrideReason,
    lines,
    setRefundType,
    setReasonId,
    setNotes,
    setIsWithoutInvoice,
    setPolicyOverride,
    setSalesInvoice,
    updateLineQuantity,
    updateLineCondition,
    reset,
  } = useRefundDraftStore()

  const { data: invoice, isFetching, error: lookupError } = useEligibleInvoiceLookup(lookupKey)
  const { data: reasons } = useRefundReasons()
  const createRefund = useCreateRefund()

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)
    setLookupKey(searchQuery.trim())
  }

  React.useEffect(() => {
    if (invoice) {
      setSalesInvoice(
        invoice.id,
        invoice.branchId,
        invoice.lines.map((l) => ({
          salesItemId: l.salesItemId,
          productId: l.productId,
          variantId: l.variantId,
          inventoryItemId: l.inventoryItemId,
          unitId: l.unitId,
          productName: l.productName,
          sku: l.sku,
          maxQuantity: l.remainingRefundableQuantity,
          quantity: '0',
          unitPrice: l.unitPrice,
          condition: 'GOOD' as ReturnProductCondition,
        })),
      )
    }
  }, [invoice, setSalesInvoice])

  const selectedLines = useMemo(
    () => lines.filter((l) => Number(l.quantity) > 0),
    [lines],
  )

  const previewSubtotal = useMemo(() => {
    return selectedLines
      .reduce(
        (acc, l) => acc.plus(new Decimal(l.quantity || '0').mul(new Decimal(l.unitPrice || '0'))),
        new Decimal(0),
      )
      .toFixed(4)
  }, [selectedLines])

  const handleSubmit = async (submitImmediately: boolean) => {
    setSubmitError(null)
    if (isWithoutInvoice) {
      const validManual = manualLines.filter(
        (m) => m.productId.trim() && m.inventoryItemId.trim() && Number(m.quantity) > 0,
      )
      if (!manualBranchId.trim() || validManual.length === 0) {
        setSubmitError(
          t(
            'errors.manualExceptionRequired',
            'Branch ID and at least one product/inventory line are required for Without-Invoice exception refunds.',
          ),
        )
        return
      }
      try {
        const created = await createRefund.mutateAsync({
          salesInvoiceId: null,
          salesOrderId: salesOrderId.trim() || null,
          branchId: manualBranchId.trim(),
          refundSource: 'MANAGEMENT',
          refundType,
          reasonId: reasonId || null,
          isWithoutInvoice: true,
          notes: notes || null,
          policyOverrideApplied: hasPolicyOverride,
          policyOverrideReason: hasPolicyOverride ? overrideReason : null,
          submitImmediately,
          idempotencyKey: `mgmt-noinv-${Date.now()}`,
          items: validManual.map((m) => ({
            productId: m.productId.trim(),
            inventoryItemId: m.inventoryItemId.trim(),
            unitId: m.unitId.trim() || '1',
            quantity: m.quantity,
            manualUnitPrice: m.manualUnitPrice || '0.0000',
            condition: m.condition,
            reasonId: reasonId || null,
          })),
        })
        reset()
        void navigate({ to: '/refunds/$refundId', params: { refundId: created.id } })
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : 'Failed to create refund')
      }
      return
    }

    if (!invoice || selectedLines.length === 0) {
      setSubmitError(t('errors.selectAtLeastOneItem', 'Select at least one item quantity to refund.'))
      return
    }
    try {
      const created = await createRefund.mutateAsync({
        salesInvoiceId: invoice.id,
        salesOrderId: salesOrderId.trim() || null,
        branchId: invoice.branchId,
        customerId: invoice.customerId,
        refundSource: 'MANAGEMENT',
        refundType,
        reasonId: reasonId || null,
        isWithoutInvoice: false,
        notes: notes || null,
        policyOverrideApplied: hasPolicyOverride,
        policyOverrideReason: hasPolicyOverride ? overrideReason : null,
        submitImmediately,
        idempotencyKey: `mgmt-${invoice.id}-${Date.now()}`,
        items: selectedLines.map((l) => ({
          salesItemId: l.salesItemId,
          productId: l.productId,
          variantId: l.variantId,
          inventoryItemId: l.inventoryItemId,
          unitId: l.unitId,
          quantity: l.quantity,
          condition: l.condition,
          reasonId: reasonId || null,
        })),
      })
      reset()
      void navigate({ to: '/refunds/$refundId', params: { refundId: created.id } })
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create refund')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {t('pages.createTitle', 'Create Refund Request')}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {t(
            'pages.createSubtitle',
            'Lookup an eligible invoice to calculate historical line refunds, pro-rated discounts, and policy status.',
          )}
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">{t('steps.lookupInvoice', '1. Find Original Invoice')}</CardTitle>
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={isWithoutInvoice}
              onChange={(e) => setIsWithoutInvoice(e.target.checked)}
            />
            <span>{t('fields.withoutInvoiceException', 'Without-Invoice Exception')}</span>
          </label>
        </CardHeader>
        <CardContent>
          {!isWithoutInvoice ? (
            <>
              <form onSubmit={handleSearch} className="flex flex-wrap gap-3">
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('placeholders.invoiceSearch', 'Enter invoice ID or invoice number (e.g. INV-...)')}
                  className="flex-1 min-w-60"
                />
                <Button type="submit" disabled={isFetching || !searchQuery.trim()}>
                  <FileSearch className="h-4 w-4 me-2" />
                  {t('actions.lookup', 'Lookup Invoice')}
                </Button>
              </form>
              {lookupError && (
                <p className="mt-2 text-xs text-rose-600">
                  {lookupError instanceof Error ? lookupError.message : 'Invoice not found'}
                </p>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {t(
                    'warnings.withoutInvoiceNotice',
                    'Without-Invoice refund requires `refunds.exception.without_invoice` permission and mandatory approval.',
                  )}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">{t('fields.branchId', 'Branch ID')}</Label>
                  <Input
                    value={manualBranchId}
                    onChange={(e) => setManualBranchId(e.target.value)}
                    placeholder="1"
                  />
                </div>
                <div>
                  <Label className="text-xs">{t('fields.salesOrderId', 'Sales Order ID (optional)')}</Label>
                  <Input
                    value={salesOrderId}
                    onChange={(e) => setSalesOrderId(e.target.value)}
                    placeholder="Optional order reference"
                  />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {isWithoutInvoice && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t('steps.manualLines', '2. Exception Item Entries')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {manualLines.map((ml) => (
                  <div key={ml.id} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
                    <div>
                      <Label className="text-xs">Product ID</Label>
                      <Input
                        value={ml.productId}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((x) => (x.id === ml.id ? { ...x, productId: e.target.value } : x)),
                          )
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Inventory Item ID</Label>
                      <Input
                        value={ml.inventoryItemId}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((x) =>
                              x.id === ml.id ? { ...x, inventoryItemId: e.target.value } : x,
                            ),
                          )
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Unit ID</Label>
                      <Input
                        value={ml.unitId}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((x) => (x.id === ml.id ? { ...x, unitId: e.target.value } : x)),
                          )
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Qty</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={ml.quantity}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((x) => (x.id === ml.id ? { ...x, quantity: e.target.value } : x)),
                          )
                        }
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Manual Unit Price</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={ml.manualUnitPrice}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((x) =>
                              x.id === ml.id ? { ...x, manualUnitPrice: e.target.value } : x,
                            ),
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('steps.details', '3. Classification & Reason')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5">
                  <Label>{t('fields.refundType', 'Refund Type')}</Label>
                  <select
                    value={refundType}
                    onChange={(e) => setRefundType(e.target.value as RefundType)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="PARTIAL_REFUND">{t('types.PARTIAL_REFUND', 'Partial Refund')}</option>
                    <option value="FULL_REFUND">{t('types.FULL_REFUND', 'Full Refund')}</option>
                    <option value="REFUND_WITHOUT_RETURN">
                      {t('types.REFUND_WITHOUT_RETURN', 'Refund Without Return')}
                    </option>
                    <option value="ORDER_CANCELLATION">
                      {t('types.ORDER_CANCELLATION', 'Order Cancellation')}
                    </option>
                  </select>
                </div>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('fields.notes', 'Operator Notes')}
                  rows={2}
                />
                {submitError && (
                  <div className="rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
                    {submitError}
                  </div>
                )}
                <Button onClick={() => handleSubmit(true)} disabled={createRefund.isPending} className="w-full">
                  <Send className="h-4 w-4 me-2" />
                  {t('actions.submitRequest', 'Create & Submit Request')}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {!isWithoutInvoice && invoice && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {!invoice.withinReturnWindow && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">
                    {t('warnings.windowExceeded', 'Return Window Exceeded ({{days}} / {{max}} days)', {
                      days: invoice.daysSinceInvoice,
                      max: invoice.maxReturnDays,
                    })}
                  </p>
                  <p className="text-xs opacity-90">
                    {t('warnings.overrideRequired', 'Enable policy override and enter a supervisor justification to proceed.')}
                  </p>
                </div>
              </div>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t('steps.selectLines', '2. Select Return Quantities')} —{' '}
                  <span className="font-mono text-amber-600">{invoice.invoiceNumber}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('fields.product', 'Product')}</TableHead>
                      <TableHead>{t('fields.soldQty', 'Sold')}</TableHead>
                      <TableHead>{t('fields.remainingQty', 'Remaining')}</TableHead>
                      <TableHead>{t('fields.unitPrice', 'Hist. Unit Price')}</TableHead>
                      <TableHead>{t('fields.returnQty', 'Return Qty')}</TableHead>
                      <TableHead>{t('fields.condition', 'Condition')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.map((line, idx) => {
                      const rowKey = line.salesItemId ?? line.inventoryItemId
                      const maxNum = Number(line.maxQuantity)
                      return (
                        <TableRow key={rowKey ?? idx}>
                          <TableCell>
                            <div className="font-medium text-sm">{line.productName}</div>
                            {line.sku && (
                              <div className="font-mono text-[11px] text-slate-400">{line.sku}</div>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {invoice.lines[idx]?.soldQuantity}
                          </TableCell>
                          <TableCell className="font-mono text-xs font-semibold text-emerald-600">
                            {line.maxQuantity}
                          </TableCell>
                          <TableCell className="font-mono text-xs">{line.unitPrice}</TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min={0}
                              max={maxNum}
                              step="0.01"
                              disabled={maxNum <= 0}
                              value={line.quantity}
                              onChange={(e) => updateLineQuantity(rowKey, e.target.value)}
                              className="w-24 h-8 font-mono"
                            />
                          </TableCell>
                          <TableCell>
                            <select
                              value={line.condition}
                              onChange={(e) =>
                                updateLineCondition(
                                  rowKey,
                                  e.target.value as ReturnProductCondition,
                                )
                              }
                              className="h-8 rounded border border-input bg-background px-2 text-xs"
                            >
                              <option value="GOOD">{t('condition.GOOD', 'Good')}</option>
                              <option value="OPENED">{t('condition.OPENED', 'Opened')}</option>
                              <option value="DAMAGED">{t('condition.DAMAGED', 'Damaged')}</option>
                              <option value="DEFECTIVE">{t('condition.DEFECTIVE', 'Defective')}</option>
                            </select>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('steps.details', '3. Classification & Reason')}</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>{t('fields.refundType', 'Refund Type')}</Label>
                  <select
                    value={refundType}
                    onChange={(e) => setRefundType(e.target.value as RefundType)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="PARTIAL_REFUND">{t('types.PARTIAL_REFUND', 'Partial Refund')}</option>
                    <option value="FULL_REFUND">{t('types.FULL_REFUND', 'Full Refund')}</option>
                    <option value="QUANTITY_REFUND">{t('types.QUANTITY_REFUND', 'Quantity Refund')}</option>
                    <option value="EXCHANGE">{t('types.EXCHANGE', 'Product Exchange')}</option>
                    <option value="DEFECTIVE_RETURN">{t('types.DEFECTIVE_RETURN', 'Defective Return')}</option>
                    <option value="REFUND_WITHOUT_RETURN">
                      {t('types.REFUND_WITHOUT_RETURN', 'Refund Without Return')}
                    </option>
                    <option value="ORDER_CANCELLATION">
                      {t('types.ORDER_CANCELLATION', 'Order Cancellation')}
                    </option>
                  </select>
                  {refundType === 'REFUND_WITHOUT_RETURN' && (
                    <p className="text-xs text-amber-600">
                      {t(
                        'hints.withoutReturnIndicator',
                        'No physical stock return or warehouse inspection will be performed.',
                      )}
                    </p>
                  )}
                  {refundType === 'ORDER_CANCELLATION' && (
                    <Input
                      className="mt-2"
                      value={salesOrderId}
                      onChange={(e) => setSalesOrderId(e.target.value)}
                      placeholder={t('placeholders.salesOrderId', 'Linked Sales Order ID (optional)')}
                    />
                  )}
                  {refundType === 'EXCHANGE' && (
                    <p className="text-xs text-sky-600">
                      {t(
                        'hints.exchangeIndicator',
                        'Submit & approve to select replacement items and generate a linked replacement invoice.',
                      )}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>{t('fields.reason', 'Refund Reason')}</Label>
                  <select
                    value={reasonId}
                    onChange={(e) => setReasonId(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">{t('placeholders.selectReason', 'Select reason...')}</option>
                    {(reasons ?? []).map((r) => (
                      <option key={String(r.id)} value={String(r.id)}>
                        {i18n.language === 'ar' ? r.nameAr : r.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <Label>{t('fields.notes', 'Operator Notes')}</Label>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                  />
                </div>

                <div className="sm:col-span-2 space-y-2 border-t pt-3">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasPolicyOverride}
                      onChange={(e) => setPolicyOverride(e.target.checked, overrideReason)}
                    />
                    <span>{t('fields.applyOverride', 'Apply Authorized Policy Override')}</span>
                  </label>
                  {hasPolicyOverride && (
                    <Input
                      value={overrideReason}
                      onChange={(e) => setPolicyOverride(true, e.target.value)}
                      placeholder={t('placeholders.overrideReason', 'Mandatory justification for override...')}
                    />
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            <RefundCalculationSummary
              subtotal={previewSubtotal}
              discountAmount="0.0000"
              promotionClawbackAmount="0.0000"
              taxAmount="0.0000"
              totalAmount={previewSubtotal}
              currencyCode={invoice.currencyCode}
            />
            {submitError && (
              <div className="rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
                {submitError}
              </div>
            )}
            <div className="flex flex-col gap-2">
              <Button
                onClick={() => handleSubmit(true)}
                disabled={createRefund.isPending || selectedLines.length === 0}
              >
                <Send className="h-4 w-4 me-2" />
                {t('actions.submitRequest', 'Create & Submit Request')}
              </Button>
              <Button
                variant="outline"
                onClick={() => handleSubmit(false)}
                disabled={createRefund.isPending || selectedLines.length === 0}
              >
                <Save className="h-4 w-4 me-2" />
                {t('actions.saveDraft', 'Save as Draft')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
