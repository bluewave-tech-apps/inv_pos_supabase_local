import React, { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, ShieldAlert, UserCheck, XCircle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  useApproveRefund,
  useRefundDetail,
  useRejectRefund,
} from '../../api/useRefunds'
import { RefundCalculationSummary } from '../blocks/RefundCalculationSummary'
import { RefundWorkflowStatusBadge } from '../ui/RefundStatusBadges'

export function RefundApprovalPage({ refundId }: { refundId: string }) {
  const { t, i18n } = useTranslation('refunds')
  const isAr = i18n.language === 'ar'
  const navigate = useNavigate()
  const { employeeProfile } = useAuth()
  const { effectivePermissions } = useAuthorization()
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
    return (
      <div className="py-10 text-center text-sm text-muted-foreground">
        {t('common.loading', 'Loading...')}
      </div>
    )
  }

  const currentEmpId = employeeProfile?.id?.toString()
  const isSelfCreator = Boolean(currentEmpId && refund.createdBy === currentEmpId)
  const isSuperAdmin =
    effectivePermissions.includes('*') || effectivePermissions.includes('system.super_admin')

  const pendingLevel = (refund.approvals ?? []).find((a) => a.decision === 'PENDING') ?? null
  const isAssignedToAnother = Boolean(
    pendingLevel?.assignedApproverId &&
      currentEmpId &&
      pendingLevel.assignedApproverId !== currentEmpId &&
      !isSuperAdmin,
  )

  const actionsBlocked =
    isSelfCreator || isAssignedToAnother || approveMutation.isPending || rejectMutation.isPending

  const handleApprove = async () => {
    setErrorMsg(null)
    try {
      await approveMutation.mutateAsync({
        approvedAmount: approvedAmount || undefined,
        comments: comments || undefined,
      })
      void navigate({ to: '/refunds/$refundId', params: { refundId } })
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : t('errors.approvalFailed', 'Approval failed'))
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
      setErrorMsg(e instanceof Error ? e.message : t('errors.rejectionFailed', 'Rejection failed'))
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold font-mono">{refund.refundNumber}</h1>
          <p className="text-sm text-muted-foreground">
            {t(
              'pages.approvalSubtitle',
              'Supervisor multi-level authorization and Segregation of Duties check',
            )}
          </p>
        </div>
        <RefundWorkflowStatusBadge status={refund.status} />
      </div>

      {isSelfCreator && (
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertDescription>
            {t(
              'errors.selfApprovalBlocked',
              'Segregation of Duties: You created this refund request and cannot approve it yourself.',
            )}
          </AlertDescription>
        </Alert>
      )}

      {isAssignedToAnother && pendingLevel && (
        <Alert variant="warning">
          <UserCheck className="h-4 w-4" />
          <AlertTitle>
            {t('approvalAssignment.assignedElsewhereTitle', 'Assigned to Another Approver')}
          </AlertTitle>
          <AlertDescription>
            {t(
              'approvalAssignment.assignedElsewhereBody',
              'Approval level {{level}} is assigned to {{name}}. Only the assigned approver or a Super Admin can decide this request.',
              {
                level: pendingLevel.approvalLevel,
                name: pendingLevel.assignedApproverName ?? pendingLevel.assignedApproverId,
              },
            )}
          </AlertDescription>
        </Alert>
      )}

      <RefundCalculationSummary
        subtotal={refund.subtotal}
        discountAmount={refund.discountAmount}
        promotionClawbackAmount={refund.promotionClawbackAmount}
        taxAmount={refund.taxAmount}
        totalAmount={refund.totalAmount}
      />

      {refund.approvals && refund.approvals.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t('sections.approvals', 'Approval Levels')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {refund.approvals.map((ap) => (
              <div
                key={ap.id}
                className="flex flex-wrap items-center justify-between gap-2 border rounded-md p-2.5"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold">
                    {t('labels.level', 'Level')} {ap.approvalLevel}
                  </div>
                  {ap.assignedApproverName && (
                    <div className="text-muted-foreground">
                      {t('approvalAssignment.assignedTo', 'Assigned to')}:{' '}
                      <span className="font-medium text-foreground">
                        {ap.assignedApproverName}
                      </span>
                    </div>
                  )}
                  {ap.approvedByName && (
                    <div className="text-muted-foreground">
                      {t('approvalAssignment.decidedBy', 'Decided by')}:{' '}
                      <span className="font-medium text-foreground">{ap.approvedByName}</span>
                    </div>
                  )}
                </div>
                <Badge
                  variant={
                    ap.decision === 'APPROVED'
                      ? 'success'
                      : ap.decision === 'REJECTED'
                        ? 'destructive'
                        : 'warning'
                  }
                >
                  {t(`approvalDecisions.${ap.decision}`, ap.decision)}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t('sections.decision', 'Approval Decision')}
          </CardTitle>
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
            <Alert variant="destructive">
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-wrap gap-3">
            <Button onClick={handleApprove} disabled={actionsBlocked} className="flex-1">
              <CheckCircle2 className="h-4 w-4 me-2" />
              {t('actions.approve', 'Approve Refund')}
            </Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={actionsBlocked}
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
