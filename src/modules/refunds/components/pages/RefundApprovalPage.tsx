import React, { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import {
  useApproveRefund,
  useRefundDetail,
  useRejectRefund,
} from '../../api/useRefunds'
import { RefundCalculationSummary } from '../blocks/RefundCalculationSummary'
import { RefundWorkflowStatusBadge } from '../ui/RefundStatusBadges'

export function RefundApprovalPage({ refundId }: { refundId: string }) {
  const { t } = useTranslation('refunds')
  const navigate = useNavigate()
  const { employeeProfile } = useAuth()
  const { data: refund, isLoading } = useRefundDetail(refundId)
  const approveMutation = useApproveRefund(refundId)
  const rejectMutation = useRejectRefund(refundId)

  const [approvedAmount, setApprovedAmount] = useState('')
  const [comments, setComments] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  React.useEffect(() => {
    if (refund && !approvedAmount) {
      setApprovedAmount(refund.totalAmount)
    }
  }, [refund, approvedAmount])

  if (isLoading || !refund) {
    return <div className="py-10 text-center text-sm text-slate-500">{t('common.loading', 'Loading...')}</div>
  }

  const isSelfCreator =
    employeeProfile?.id !== undefined &&
    refund.createdBy === employeeProfile.id.toString()

  const handleApprove = async () => {
    setErrorMsg(null)
    try {
      await approveMutation.mutateAsync({
        approvedAmount: approvedAmount || undefined,
        comments: comments || undefined,
      })
      void navigate({ to: '/refunds/$refundId', params: { refundId } })
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Approval failed')
    }
  }

  const handleReject = async () => {
    setErrorMsg(null)
    if (comments.trim().length < 2) {
      setErrorMsg(t('errors.rejectionReasonRequired', 'Rejection comments are required.'))
      return
    }
    try {
      await rejectMutation.mutateAsync({ reason: comments.trim() })
      void navigate({ to: '/refunds/$refundId', params: { refundId } })
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Rejection failed')
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold font-mono">{refund.refundNumber}</h1>
          <p className="text-sm text-slate-500">
            {t('pages.approvalSubtitle', 'Supervisor multi-level authorization and Segregation of Duties check')}
          </p>
        </div>
        <RefundWorkflowStatusBadge status={refund.status} />
      </div>

      {isSelfCreator && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 p-3 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            {t(
              'errors.selfApprovalBlocked',
              'Segregation of Duties: You created this refund request and cannot approve it yourself.',
            )}
          </span>
        </div>
      )}

      <RefundCalculationSummary
        subtotal={refund.subtotal}
        discountAmount={refund.discountAmount}
        promotionClawbackAmount={refund.promotionClawbackAmount}
        taxAmount={refund.taxAmount}
        totalAmount={refund.totalAmount}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('sections.decision', 'Approval Decision')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t('fields.approvedAmount', 'Authorized Refund Amount')}</Label>
            <Input
              type="number"
              step="0.01"
              value={approvedAmount}
              onChange={(e) => setApprovedAmount(e.target.value)}
              className="font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t('fields.comments', 'Decision Comments / Rejection Reason')}</Label>
            <Textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={3}
              placeholder={t('placeholders.approvalComments', 'Enter review rationale...')}
            />
          </div>

          {errorMsg && (
            <div className="rounded bg-rose-50 dark:bg-rose-950/40 p-2.5 text-xs text-rose-600 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              onClick={handleApprove}
              disabled={isSelfCreator || approveMutation.isPending || rejectMutation.isPending}
              className="flex-1"
            >
              <CheckCircle2 className="h-4 w-4 me-2" />
              {t('actions.approve', 'Approve Refund')}
            </Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={isSelfCreator || approveMutation.isPending || rejectMutation.isPending}
              className="flex-1"
            >
              <XCircle className="h-4 w-4 me-2" />
              {t('actions.reject', 'Reject Refund')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
