import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Send,
  XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  useCancelRefund,
  useExecuteExchangeRefund,
  usePreviewRefundEvaluation,
  useRefundDetail,
  useReverseCompletedRefund,
  useSubmitRefund,
} from '../../api/useRefunds'
import type { AssignedRefundApproverInput } from '../../types/refund.types'
import {
  RefundInventoryStatusBadge,
  RefundPaymentStatusBadge,
  RefundTypeBadge,
  RefundWorkflowStatusBadge,
} from '../ui/RefundStatusBadges'
import { RefundApproverSelector } from '../blocks/RefundApproverSelector'
import { RefundCalculationSummary } from '../blocks/RefundCalculationSummary'

export function RefundDetailsPage({ refundId }: { refundId: string }) {
  const { t, i18n } = useTranslation('refunds')
  const isAr = i18n.language === 'ar'
  const { hasPermission: can } = useAuthorization()
  const { data: refund, isLoading, error } = useRefundDetail(refundId)
  const activeRefundId = refund?.id ?? refundId
  const submitMutation = useSubmitRefund(refundId)
  const cancelMutation = useCancelRefund(refundId)
  const reverseMutation = useReverseCompletedRefund(activeRefundId)
  const exchangeMutation = useExecuteExchangeRefund(activeRefundId)
  const [cancelReason, setCancelReason] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false)
  const [draftApprovers, setDraftApprovers] = useState<AssignedRefundApproverInput[]>([])
  const [draftApproverError, setDraftApproverError] = useState<string | null>(null)
  const [exWarehouseId, setExWarehouseId] = useState('1')
  const [exInventoryItemId, setExInventoryItemId] = useState('')
  const [exUnitId, setExUnitId] = useState('1')
  const [exQty, setExQty] = useState('1')
  const [exUnitPrice, setExUnitPrice] = useState('')

  const draftPreview = usePreviewRefundEvaluation(
    refund && refund.status === 'DRAFT'
      ? {
          salesInvoiceId: refund.salesInvoiceId,
          branchId: refund.branchId,
          refundType: refund.refundType,
          reasonId: refund.reasonId,
          isWithoutInvoice: refund.isWithoutInvoice,
          hasPolicyOverride: refund.policyOverrideApplied,
          overrideReason: refund.policyOverrideReason,
          items: refund.items.map((it) => ({
            salesItemId: it.salesItemId,
            productId: it.productId,
            variantId: it.variantId,
            inventoryItemId: it.inventoryItemId,
            unitId: it.unitId,
            quantity: it.quantity,
            manualUnitPrice: it.unitPrice,
          })),
        }
      : null,
    Boolean(refund && refund.status === 'DRAFT'),
  )

  if (isLoading) {
    return <div className="py-10 text-center text-sm text-muted-foreground">{t('common.loading', 'Loading...')}</div>
  }
  if (error || !refund) {
    return (
      <div className="py-10 text-center text-sm text-rose-600">
        {error instanceof Error ? error.message : t('errors.notFound', 'Refund request not found')}
      </div>
    )
  }

  const canApprove = can('refunds.approval.approve') || can('refunds.approve')
  const canInspect = can('refunds.inspection.inspect_items') || can('refunds.inspect_items')
  const canPay = can('refunds.payment.process') || can('refunds.process_payment')
  const canCancel = can('refunds.request.cancel') || can('refunds.cancel')
  const canReverseCompleted = can('refunds.exception.reverse_completed')

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold font-mono">{refund.refundNumber}</h1>
            <RefundWorkflowStatusBadge status={refund.status} />
            <RefundPaymentStatusBadge status={refund.paymentStatus} />
            <RefundInventoryStatusBadge status={refund.inventoryStatus} />
            <RefundTypeBadge refundType={refund.refundType} />
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {t('fields.invoiceNumber', 'Invoice #')}:{' '}
            <span className="font-mono">{refund.salesInvoiceNumber ?? '—'}</span> •{' '}
            {t('fields.customer', 'Customer')}:{' '}
            {refund.customerName ?? t('fields.walkInCustomer', 'Walk-in Customer')} •{' '}
            {t('fields.createdBy', 'Created by')}: {refund.createdByName ?? refund.createdBy}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {refund.status === 'DRAFT' && (
            <Button
              onClick={() => {
                setActionError(null)
                if (draftPreview.data?.policy.requiresApproval) {
                  setDraftApproverError(null)
                  setSubmitDialogOpen(true)
                  return
                }
                submitMutation.mutate(undefined, {
                  onError: (e) =>
                    setActionError(e instanceof Error ? e.message : t('errors.submitFailed', 'Submit failed')),
                })
              }}
              disabled={submitMutation.isPending}
            >
              <Send className="h-4 w-4 me-2" />
              {t('actions.submit', 'Submit for Review')}
            </Button>
          )}
          {canApprove && refund.status === 'PENDING_APPROVAL' && (
            <Button asChild>
              <Link to="/refunds/$refundId/approve" params={{ refundId: refund.id }}>
                <CheckCircle2 className="h-4 w-4 me-2" />
                {t('actions.openApprovalDesk', 'Approval Desk')}
              </Link>
            </Button>
          )}
          {canInspect &&
            refund.requiresPhysicalReturn &&
            ['APPROVED', 'RECEIVED', 'INSPECTION_PENDING', 'INSPECTED'].includes(
              refund.status,
            ) && (
              <Button variant="outline" asChild>
                <Link to="/refunds/$refundId/inspect" params={{ refundId: refund.id }}>
                  <ClipboardCheck className="h-4 w-4 me-2" />
                  {t('actions.openInspectionDesk', 'Warehouse Inspection')}
                </Link>
              </Button>
            )}
          {canPay &&
            ['APPROVED', 'INSPECTED', 'PROCESSING', 'PARTIALLY_COMPLETED'].includes(
              refund.status,
            ) &&
            refund.paymentStatus !== 'REFUNDED' && (
              <Button variant="outline" asChild>
                <Link to="/refunds/$refundId/payment" params={{ refundId: refund.id }}>
                  <CreditCard className="h-4 w-4 me-2" />
                  {t('actions.openPaymentDesk', 'Execute Payout')}
                </Link>
              </Button>
            )}
          {canReverseCompleted &&
            (refund.status === 'COMPLETED' || refund.status === 'CLOSED') && (
              <Button
                variant="destructive"
                disabled={reverseMutation.isPending}
                onClick={() => {
                  const reason = window.prompt(
                    t('prompts.reverseReason', 'Reason for reversing completed refund:'),
                  )
                  if (reason && reason.trim().length >= 5) {
                    reverseMutation.mutate(
                      {
                        reason: reason.trim(),
                        idempotencyKey: `rev-${refund.id}-${Date.now()}`,
                      },
                      {
                        onError: (e) =>
                          setActionError(e instanceof Error ? e.message : t('errors.reversalFailed', 'Reversal failed')),
                      },
                    )
                  }
                }}
              >
                {t('actions.reverseCompleted', 'Reverse Completed Refund')}
              </Button>
            )}
        </div>
      </div>

      {actionError && (
        <div className="rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-sm text-rose-700 dark:text-rose-300">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {refund.refundType === 'EXCHANGE' &&
            !refund.exchangeId &&
            canPay &&
            ['APPROVED', 'RECEIVED', 'INSPECTED', 'PROCESSING'].includes(refund.status) && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {t('sections.executeExchange', 'Execute Product Exchange')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
                  <div>
                    <span className="text-xs text-muted-foreground">
                      {t('exchange.warehouseId', 'Warehouse ID')}
                    </span>
                    <Input
                      value={exWarehouseId}
                      onChange={(e) => setExWarehouseId(e.target.value)}
                    />
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">
                      {t('exchange.replacementInvItemId', 'Replacement Inv. Item ID')}
                    </span>
                    <Input
                      value={exInventoryItemId}
                      onChange={(e) => setExInventoryItemId(e.target.value)}
                      placeholder={t('exchange.replacementInvItemPlaceholder', 'Inv Item ID')}
                    />
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">
                      {t('exchange.unitId', 'Unit ID')}
                    </span>
                    <Input value={exUnitId} onChange={(e) => setExUnitId(e.target.value)} />
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">
                      {t('exchange.qty', 'Qty')}
                    </span>
                    <Input value={exQty} onChange={(e) => setExQty(e.target.value)} />
                  </div>
                  <div>
                    <Button
                      className="w-full"
                      disabled={exchangeMutation.isPending || !exInventoryItemId.trim()}
                      onClick={() =>
                        exchangeMutation.mutate(
                          {
                            replacementWarehouseId: exWarehouseId.trim() || '1',
                            replacementItems: [
                              {
                                inventoryItemId: exInventoryItemId.trim(),
                                unitOfMeasureId: exUnitId.trim() || '1',
                                quantity: exQty || '1',
                                ...(exUnitPrice.trim() ? { unitPrice: exUnitPrice.trim() } : {}),
                              },
                            ],
                            idempotencyKey: `ex-${refund.id}-${Date.now()}`,
                          },
                          {
                            onError: (e) =>
                              setActionError(
                                e instanceof Error ? e.message : t('errors.exchangeFailed', 'Exchange failed'),
                              ),
                          },
                        )
                      }
                    >
                      {t('actions.executeExchange', 'Create Replacement Invoice')}
                    </Button>
                  </div>
                  <div className="col-span-2 sm:col-span-5">
                    <Input
                      value={exUnitPrice}
                      onChange={(e) => setExUnitPrice(e.target.value)}
                      placeholder={t(
                        'exchange.overridePricePlaceholder',
                        'Optional override unit price (uses price list / original price if empty)',
                      )}
                      className="h-8 text-xs"
                    />
                  </div>
                </CardContent>
              </Card>
            )}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('sections.items', 'Refund Line Items')}</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('fields.product', 'Product')}</TableHead>
                    <TableHead>{t('fields.qty', 'Qty')}</TableHead>
                    <TableHead>{t('fields.receivedQty', 'Received')}</TableHead>
                    <TableHead>{t('fields.disposedQty', 'Disposed')}</TableHead>
                    <TableHead>{t('fields.unitPrice', 'Unit Price')}</TableHead>
                    <TableHead>{t('fields.refundAmount', 'Net Line Total')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {refund.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="font-medium text-sm">{item.productName ?? item.productId}</div>
                        {item.sku && (
                          <div className="font-mono text-[11px] text-muted-foreground">{item.sku}</div>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{item.quantity}</TableCell>
                      <TableCell className="font-mono text-xs">{item.receivedQuantity}</TableCell>
                      <TableCell className="font-mono text-xs">{item.disposedQuantity}</TableCell>
                      <TableCell className="font-mono text-xs">{item.unitPrice}</TableCell>
                      <TableCell className="font-mono font-semibold text-xs">
                        {item.refundAmount}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('sections.timeline', 'Audit & Status Timeline')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(refund.statusHistory ?? []).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-start justify-between gap-4 border-b last:border-b-0 pb-2 text-xs"
                >
                  <div>
                    <p className="font-semibold">
                      {entry.previousStatus
                        ? `${t(`statuses.${entry.previousStatus}`, entry.previousStatus)} → `
                        : ''}
                      {t(`statuses.${entry.newStatus}`, entry.newStatus)}
                    </p>
                    {entry.changeReason && (
                      <p className="text-muted-foreground">{entry.changeReason}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {entry.changedByName ?? entry.changedBy}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                    {new Date(entry.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <RefundCalculationSummary
            subtotal={refund.subtotal}
            discountAmount={refund.discountAmount}
            promotionClawbackAmount={refund.promotionClawbackAmount}
            taxAmount={refund.taxAmount}
            totalAmount={refund.totalAmount}
            approvedAmount={refund.approvedAmount}
            refundedAmount={refund.refundedAmount}
          />

          {refund.approvals && refund.approvals.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('sections.approvals', 'Approval Levels')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {refund.approvals.map((ap) => (
                  <div key={ap.id} className="flex items-center justify-between border rounded p-2">
                    <div className="space-y-0.5">
                      <span className="font-semibold">
                        {t('labels.level', 'Level')} {ap.approvalLevel}
                      </span>
                      {ap.assignedApproverName && (
                        <p className="text-muted-foreground">
                          {t('approvalAssignment.assignedTo', 'Assigned to')}:{' '}
                          <span className="font-medium text-foreground">
                            {ap.assignedApproverName}
                          </span>
                        </p>
                      )}
                      {ap.approvedByName && (
                        <p className="text-muted-foreground">
                          {t('approvalAssignment.decidedBy', 'Decided by')}: {ap.approvedByName}
                        </p>
                      )}
                      {ap.comments && <p className="text-muted-foreground">{ap.comments}</p>}
                    </div>
                    <span className="font-mono font-semibold">
                      {t(`approvalDecisions.${ap.decision}`, ap.decision)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {canCancel &&
            !['COMPLETED', 'CLOSED', 'CANCELLED', 'REJECTED'].includes(refund.status) &&
            refund.paymentStatus !== 'REFUNDED' && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base text-rose-600">
                    {t('actions.cancelRequest', 'Cancel Refund Request')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Input
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder={t('placeholders.cancelReason', 'Cancellation reason...')}
                  />
                  <Button
                    variant="destructive"
                    size="sm"
                    className="w-full"
                    disabled={cancelMutation.isPending || cancelReason.trim().length < 2}
                    onClick={() =>
                      cancelMutation.mutate(
                        { reason: cancelReason },
                        {
                          onError: (e) =>
                            setActionError(e instanceof Error ? e.message : t('errors.cancelFailed', 'Cancel failed')),
                        },
                      )
                    }
                  >
                    <XCircle className="h-4 w-4 me-2" />
                    {t('actions.confirmCancel', 'Confirm Cancellation')}
                  </Button>
                </CardContent>
              </Card>
            )}
        </div>
      </div>

      {refund.status === 'DRAFT' && draftPreview.data?.policy.requiresApproval && (
        <Dialog open={submitDialogOpen} onOpenChange={setSubmitDialogOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {t('approvalAssignment.submitDialogTitle', 'Select Approver(s) to Submit')}
              </DialogTitle>
              <DialogDescription>
                {t(
                  'approvalAssignment.submitDialogDesc',
                  'This draft requires supervisor approval before processing. Assign an eligible approver for each required level.',
                )}
              </DialogDescription>
            </DialogHeader>
            <RefundApproverSelector
              branchId={refund.branchId}
              totalAmount={refund.totalAmount}
              refundType={refund.refundType}
              isWithoutInvoice={refund.isWithoutInvoice}
              hasPolicyOverride={refund.policyOverrideApplied}
              approvalLevelsRequired={draftPreview.data.policy.approvalLevelsRequired}
              reasonsRequiringApproval={draftPreview.data.policy.reasonsRequiringApproval}
              assignedApprovers={draftApprovers}
              onSelectApprover={(lvl, empId) => {
                setDraftApproverError(null)
                setDraftApprovers((prev) =>
                  [...prev.filter((a) => a.approvalLevel !== lvl), ...(empId ? [{ approvalLevel: lvl, approverEmployeeId: empId }] : [])].sort(
                    (a, b) => a.approvalLevel - b.approvalLevel,
                  ),
                )
              }}
              error={draftApproverError ?? undefined}
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setSubmitDialogOpen(false)}>
                {t('actions.cancel', 'Cancel')}
              </Button>
              <Button
                disabled={submitMutation.isPending}
                onClick={() => {
                  const needed = Math.max(1, draftPreview.data?.policy.approvalLevelsRequired ?? 1)
                  const map = new Map(draftApprovers.map((a) => [a.approvalLevel, a.approverEmployeeId]))
                  for (let lvl = 1; lvl <= needed; lvl++) {
                    if (!map.get(lvl)) {
                      setDraftApproverError(
                        t(
                          'errors.approverRequiredPerLevel',
                          'Please assign an authorized approver for all required approval levels.',
                        ),
                      )
                      return
                    }
                  }
                  submitMutation.mutate(
                    { assignedApprovers: draftApprovers },
                    {
                      onSuccess: () => setSubmitDialogOpen(false),
                      onError: (e) =>
                        setDraftApproverError(
                          e instanceof Error ? e.message : t('errors.submitFailed', 'Submit failed'),
                        ),
                    },
                  )
                }}
              >
                <Send className="h-4 w-4 me-2" />
                {t('actions.submit', 'Submit for Review')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
