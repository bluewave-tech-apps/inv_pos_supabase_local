import React from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { RefundPreviewEvaluationDTO } from '../../types/refund.types'

interface RefundPolicyStatusCardProps {
  policy: RefundPreviewEvaluationDTO['policy'] | null | undefined
  currencyCode?: string
  isLoading?: boolean
}

export function RefundPolicyStatusCard({
  policy,
  currencyCode = 'EGP',
  isLoading = false,
}: RefundPolicyStatusCardProps) {
  const { t } = useTranslation('refunds')

  if (!policy) return null

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2">
            {policy.requiresApproval ? (
              <ShieldAlert className="h-4 w-4 text-amber-500" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            )}
            {t('policyPreview.title', 'Live Policy & Gate Evaluation')}
          </CardTitle>
          {isLoading && (
            <span className="text-[11px] text-muted-foreground">
              {t('common.updating', 'Updating...')}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            {t('policyPreview.approvalGate', 'Approval Gate')}
          </span>
          {policy.requiresApproval ? (
            <Badge variant="warning">
              {t('policyPreview.approvalNeeded', 'Required ({{levels}} lvl)', {
                levels: policy.approvalLevelsRequired,
              })}
            </Badge>
          ) : (
            <Badge variant="success">{t('policyPreview.autoApproved', 'Auto-Approved')}</Badge>
          )}
        </div>

        {policy.daysSinceInvoice !== null && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" />
              {t('policyPreview.returnWindow', 'Return Window')}
            </span>
            <Badge variant={policy.withinReturnWindow ? 'success' : 'destructive'}>
              {policy.daysSinceInvoice} / {policy.maxReturnDays}d
            </Badge>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <PackageCheck className="h-3.5 w-3.5" />
            {t('policyPreview.physicalReturn', 'Physical Return')}
          </span>
          <Badge variant={policy.requiresPhysicalReturn ? 'info' : 'outline'}>
            {policy.requiresPhysicalReturn
              ? t('common.required', 'Required')
              : t('common.notRequired', 'Not Required')}
          </Badge>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <ClipboardCheck className="h-3.5 w-3.5" />
            {t('policyPreview.inspection', 'Warehouse Inspection')}
          </span>
          <Badge variant={policy.requiresInspection ? 'info' : 'outline'}>
            {policy.requiresInspection
              ? t('common.required', 'Required')
              : t('common.notRequired', 'Not Required')}
          </Badge>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t">
          <span className="text-muted-foreground">
            {t('policyPreview.autoApproveLimit', 'Auto-Approve Limit')}
          </span>
          <span className="font-mono font-semibold">
            {Number(policy.maxAmountWithoutApproval).toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}{' '}
            {currencyCode}
          </span>
        </div>

        {policy.violations.length > 0 ? (
          <div className="space-y-2 pt-1">
            {policy.violations.map((v) => (
              <Alert key={v.code} variant={v.canOverride ? 'warning' : 'destructive'}>
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>{v.code}</AlertTitle>
                <AlertDescription>{v.message}</AlertDescription>
              </Alert>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 pt-1">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{t('policyPreview.allGatesClear', 'All policy rules satisfied')}</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
