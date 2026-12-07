import React, { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import Decimal from 'decimal.js'
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  useProcessRefundPayment,
  useReconcileRefundPayment,
  useRefundDetail,
  useRetryRefundPayment,
} from '../../api/useRefunds'
import {
  RefundPaymentStatusBadge,
  RefundWorkflowStatusBadge,
} from '../ui/RefundStatusBadges'

type PaymentMethodOption =
  | 'CASH'
  | 'CARD'
  | 'MOBILE_WALLET'
  | 'BANK_TRANSFER'
  | 'STORE_CREDIT'
  | 'GIFT_CARD'
  | 'OTHER'

interface SplitPaymentDraft {
  id: string
  paymentMethod: PaymentMethodOption
  amount: string
  externalReference: string
  giftCardNumber: string
  simulateFailure: boolean
  idempotencyKey: string
}

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `refpay-${crypto.randomUUID()}`
  }
  return `refpay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

const PAYMENT_METHODS: PaymentMethodOption[] = [
  'CASH',
  'CARD',
  'MOBILE_WALLET',
  'BANK_TRANSFER',
  'STORE_CREDIT',
  'GIFT_CARD',
  'OTHER',
]

export function RefundPaymentPage({ refundId }: { refundId: string }) {
  const { t, i18n } = useTranslation('refunds')
  const isAr = i18n.language === 'ar'
  const { data: refund, isLoading } = useRefundDetail(refundId)
  const processMut = useProcessRefundPayment(refundId)
  const retryMut = useRetryRefundPayment(refundId)
  const reconcileMut = useReconcileRefundPayment(refundId)

  const [rows, setRows] = useState<SplitPaymentDraft[]>([
    {
      id: 'split-1',
      paymentMethod: 'CASH',
      amount: '',
      externalReference: '',
      giftCardNumber: '',
      simulateFailure: false,
      idempotencyKey: makeIdempotencyKey(),
    },
  ])
  const [posSessionId, setPosSessionId] = useState('')
  const [posTerminalId, setPosTerminalId] = useState('')
  const [reconcileRefs, setReconcileRefs] = useState<Record<string, string>>({})
  const [retryRefs, setRetryRefs] = useState<Record<string, string>>({})
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const settledTotal = useMemo(() => {
    if (!refund) return new Decimal(0)
    return (refund.payments ?? [])
      .filter((p) => p.status === 'REFUNDED')
      .reduce((acc, p) => acc.plus(p.amount), new Decimal(0))
  }, [refund])

  const authorizedTotal = useMemo(() => {
    if (!refund) return new Decimal(0)
    const app = new Decimal(refund.approvedAmount)
    return app.gt(0) ? app : new Decimal(refund.totalAmount)
  }, [refund])

  const remainingBalance = useMemo(() => {
    if (!refund) return new Decimal(0)
    const net = authorizedTotal.minus(settledTotal)
    return net.lt(0) ? new Decimal(0) : net
  }, [refund, authorizedTotal, settledTotal])

  const draftSum = useMemo(
    () =>
      rows.reduce((acc, r) => {
        const val = Number(r.amount)
        return Number.isFinite(val) && val > 0 ? acc.plus(val) : acc
      }, new Decimal(0)),
    [rows],
  )

  if (isLoading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        {t('payment.loadingDetails', 'Loading refund payment details...')}
      </div>
    )
  }

  if (!refund) {
    return (
      <div className="p-6 text-sm text-destructive">
        {t('payment.notFound', 'Refund request not found.')}
      </div>
    )
  }

  const addSplitRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `split-${Date.now()}-${prev.length + 1}`,
        paymentMethod: 'CARD',
        amount: remainingBalance.minus(draftSum).gt(0)
          ? remainingBalance.minus(draftSum).toFixed(2)
          : '0.00',
        externalReference: '',
        giftCardNumber: '',
        simulateFailure: false,
        idempotencyKey: makeIdempotencyKey(),
      },
    ])
  }

  const updateRow = (id: string, patch: Partial<SplitPaymentDraft>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  const removeRow = (id: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev))
  }

  const handleFillRemaining = () => {
    setRows((prev) =>
      prev.map((r, idx) =>
        idx === 0 ? { ...r, amount: remainingBalance.toFixed(2) } : r,
      ),
    )
  }

  const handleProcessPayments = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      await processMut.mutateAsync({
        payments: rows.map((r) => ({
          paymentMethod: r.paymentMethod,
          amount: Number(r.amount || 0).toFixed(4),
          externalReference: r.externalReference || null,
          giftCardNumber:
            r.paymentMethod === 'GIFT_CARD' && r.giftCardNumber
              ? r.giftCardNumber
              : null,
          simulateFailure: r.simulateFailure || undefined,
          idempotencyKey: r.idempotencyKey,
        })),
        posSessionId: posSessionId.trim() || refund.cashSessionId || null,
        posTerminalId: posTerminalId.trim() || refund.posTerminalId || null,
        executeSynchronously: true,
      })
      setSuccessMsg(t('payment.payoutsSuccess', 'Refund payout(s) processed successfully.'))
      setRows([
        {
          id: `split-${Date.now()}`,
          paymentMethod: 'CASH',
          amount: '',
          externalReference: '',
          giftCardNumber: '',
          simulateFailure: false,
          idempotencyKey: makeIdempotencyKey(),
        },
      ])
    } catch (err: any) {
      setErrorMsg(err?.message ?? t('payment.payoutsFailed', 'Payment processing failed'))
    }
  }

  const handleRetry = async (refundPaymentId: string) => {
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      await retryMut.mutateAsync({
        refundPaymentId,
        externalReference: retryRefs[refundPaymentId] || null,
      })
      setSuccessMsg(t('payment.retrySuccess', 'Payment retry succeeded.'))
    } catch (err: any) {
      setErrorMsg(err?.message ?? t('payment.retryFailed', 'Retry failed'))
    }
  }

  const handleReconcile = async (refundPaymentId: string) => {
    setErrorMsg(null)
    setSuccessMsg(null)
    const ref = (reconcileRefs[refundPaymentId] ?? '').trim()
    if (!ref) {
      setErrorMsg(
        t('payment.reconcileRefRequired', 'External settlement reference is required to reconcile.'),
      )
      return
    }
    try {
      await reconcileMut.mutateAsync({
        refundPaymentId,
        externalReference: ref,
      })
      setSuccessMsg(t('payment.reconcileSuccess', 'Payment reconciled successfully.'))
    } catch (err: any) {
      setErrorMsg(err?.message ?? t('payment.reconcileFailed', 'Reconciliation failed'))
    }
  }

  return (
    <div className="space-y-6 p-6" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link to="/refunds/$refundId" params={{ refundId }}>
              <ArrowLeft className="h-4 w-4 me-1.5 rtl:rotate-180" />
              {t('payment.backToDetails', 'Back to Details')}
            </Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              {t('payment.title', 'Refund Payment & Reconciliation')} — {refund.refundNumber}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('payment.invoiceLabel', 'Invoice:')}{' '}
              {refund.salesInvoiceNumber ?? refund.salesInvoiceId ?? t('common.na', 'N/A')} •{' '}
              {t('payment.customerLabel', 'Customer:')}{' '}
              {refund.customerName ?? t('fields.walkInCustomer', 'Walk-in Customer')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <RefundWorkflowStatusBadge status={refund.status} />
          <RefundPaymentStatusBadge status={refund.paymentStatus} />
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive flex items-center gap-2">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t('payment.authorizedNetRefund', 'Authorized Net Refund')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono">
              {authorizedTotal.toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t('payment.settledPayouts', 'Settled Payouts')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-emerald-600">
              {settledTotal.toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t('payment.remainingPayable', 'Remaining Payable')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-amber-600">
              {remainingBalance.toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t('payment.currentAllocation', 'Current Allocation')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono">
              {draftSum.toFixed(2)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Split Method Allocator */}
      {remainingBalance.gt(0) && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">
              {t('payment.splitAllocatorTitle', 'Split Payment Allocator')}
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleFillRemaining}
              >
                {t('payment.fillRemaining', 'Fill Remaining')}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={addSplitRow}>
                <Plus className="h-4 w-4 me-1" />
                {t('payment.addSplitTender', 'Add Split Tender')}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProcessPayments} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs">
                    {t('payment.posSessionId', 'POS Session ID (optional)')}
                  </Label>
                  <Input
                    value={posSessionId}
                    onChange={(e) => setPosSessionId(e.target.value)}
                    placeholder={
                      refund.cashSessionId ??
                      t('payment.posSessionPlaceholder', 'Session ID for Cash Out')
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">
                    {t('payment.posTerminalId', 'POS Terminal ID (optional)')}
                  </Label>
                  <Input
                    value={posTerminalId}
                    onChange={(e) => setPosTerminalId(e.target.value)}
                    placeholder={
                      refund.posTerminalId ??
                      t('payment.posTerminalPlaceholder', 'Terminal ID')
                    }
                  />
                </div>
              </div>

              <div className="space-y-3">
                {rows.map((row, idx) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end border rounded-lg p-3 bg-muted/20"
                  >
                    <div className="md:col-span-3">
                      <Label className="text-xs">
                        {t('payment.methodIndex', 'Method #{{index}}', { index: idx + 1 })}
                      </Label>
                      <Select
                        value={row.paymentMethod}
                        onValueChange={(val) =>
                          updateRow(row.id, {
                            paymentMethod: val as PaymentMethodOption,
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PAYMENT_METHODS.map((m) => (
                            <SelectItem key={m} value={m}>
                              {t(`paymentMethods.${m}`, m)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="md:col-span-2">
                      <Label className="text-xs">{t('payment.amount', 'Amount')}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={row.amount}
                        onChange={(e) => updateRow(row.id, { amount: e.target.value })}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <Label className="text-xs">
                        {t('payment.externalReference', 'External Reference')}
                      </Label>
                      <Input
                        value={row.externalReference}
                        onChange={(e) =>
                          updateRow(row.id, { externalReference: e.target.value })
                        }
                        placeholder={t('payment.externalRefPlaceholder', 'Auth / Transfer ref')}
                      />
                    </div>
                    <div className="md:col-span-3">
                      {row.paymentMethod === 'GIFT_CARD' ? (
                        <>
                          <Label className="text-xs">
                            {t('payment.giftCardNumber', 'Gift Card Number')}
                          </Label>
                          <Input
                            value={row.giftCardNumber}
                            onChange={(e) =>
                              updateRow(row.id, { giftCardNumber: e.target.value })
                            }
                            placeholder={t('payment.giftCardPlaceholder', 'GC-...')}
                          />
                        </>
                      ) : (
                        <>
                          <Label className="text-xs">
                            {t('payment.idempotencyKey', 'Idempotency Key')}
                          </Label>
                          <Input
                            value={row.idempotencyKey}
                            onChange={(e) =>
                              updateRow(row.id, { idempotencyKey: e.target.value })
                            }
                          />
                        </>
                      )}
                    </div>
                    <div className="md:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={rows.length <= 1}
                        onClick={() => removeRow(row.id)}
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={processMut.isPending}>
                  <CreditCard className="h-4 w-4 me-2" />
                  {processMut.isPending
                    ? t('payment.processingPayouts', 'Processing Payouts...')
                    : t('payment.processPayment', 'Process Refund Payment')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Payment Ledger & Attempt History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t('payment.ledgerTitle', 'Refund Payments & Attempt History')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(refund.payments ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('payment.emptyLedger', 'No refund payments initiated yet.')}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('payment.colMethod', 'Method')}</TableHead>
                  <TableHead>{t('payment.colAmount', 'Amount')}</TableHead>
                  <TableHead>{t('payment.colStatus', 'Status')}</TableHead>
                  <TableHead>{t('payment.colReference', 'Reference')}</TableHead>
                  <TableHead>{t('payment.colAttempts', 'Gateway Attempts')}</TableHead>
                  <TableHead>{t('payment.colReconciled', 'Reconciled')}</TableHead>
                  <TableHead className="text-end">{t('payment.colActions', 'Actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(refund.payments ?? []).map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="font-medium">
                      {t(`paymentMethods.${payment.paymentMethod}`, payment.paymentMethod)}
                    </TableCell>
                    <TableCell className="font-mono">
                      {Number(payment.amount).toFixed(2)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          payment.status === 'REFUNDED'
                            ? 'default'
                            : payment.status === 'FAILED'
                              ? 'destructive'
                              : 'secondary'
                        }
                      >
                        {t(`paymentStatuses.${payment.status}`, payment.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs font-mono">
                      {payment.externalReference ?? '—'}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1 text-xs">
                        {payment.attempts.map((a) => (
                          <div
                            key={a.id}
                            className="flex items-center gap-1.5 text-muted-foreground"
                          >
                            <span className="font-mono">#{a.attemptNumber}</span>
                            <Badge variant="outline" className="text-[10px] py-0">
                              {t(`paymentStatuses.${a.status}`, a.status)}
                            </Badge>
                            <span>{a.providerName}</span>
                            {a.errorMessage && (
                              <span className="text-destructive">({a.errorMessage})</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      {payment.isReconciled ? (
                        <Badge variant="outline" className="text-emerald-600 border-emerald-500/40">
                          <ShieldCheck className="h-3 w-3 me-1" />
                          {t('payment.reconciledBadge', 'Reconciled')}
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {t('payment.pendingBadge', 'Pending')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex items-center justify-end gap-2">
                        {payment.status === 'FAILED' && (
                          <div className="flex items-center gap-1.5">
                            <Input
                              className="h-8 w-32 text-xs"
                              placeholder={t('payment.retryRefPlaceholder', 'New ref (opt)')}
                              value={retryRefs[payment.id] ?? ''}
                              onChange={(e) =>
                                setRetryRefs((prev) => ({
                                  ...prev,
                                  [payment.id]: e.target.value,
                                }))
                              }
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={retryMut.isPending}
                              onClick={() => handleRetry(payment.id)}
                            >
                              <RefreshCw className="h-3.5 w-3.5 me-1" />
                              {t('payment.retry', 'Retry')}
                            </Button>
                          </div>
                        )}
                        {payment.status === 'REFUNDED' && !payment.isReconciled && (
                          <div className="flex items-center gap-1.5">
                            <Input
                              className="h-8 w-36 text-xs"
                              placeholder={t('payment.reconcileRefPlaceholder', 'Bank / Gateway ref')}
                              value={reconcileRefs[payment.id] ?? ''}
                              onChange={(e) =>
                                setReconcileRefs((prev) => ({
                                  ...prev,
                                  [payment.id]: e.target.value,
                                }))
                              }
                            />
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={reconcileMut.isPending}
                              onClick={() => handleReconcile(payment.id)}
                            >
                              <ShieldCheck className="h-3.5 w-3.5 me-1" />
                              {t('payment.reconcile', 'Reconcile')}
                            </Button>
                          </div>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
