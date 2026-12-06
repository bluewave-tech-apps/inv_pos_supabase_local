import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatLocaleDateTime } from '@/lib/i18n/format'
import {
  CheckCircle2,
  Send,
  Rocket,
  Pause,
  Play,
  Archive,
  GitBranch,
  Lock,
  Unlock,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { PromotionStatusBadge } from './PromotionStatusBadge'
import { ConditionBuilder } from './ConditionBuilder'
import { RewardBuilder } from './RewardBuilder'
import { ScopeChannelSelector } from './ScopeChannelSelector'

interface PromotionDetailsTabsProps {
  promotion: any
  currentEmployeeId?: string | null
  canBypassSod?: boolean
  onSubmit: (versionId: string) => Promise<void>
  onApprove: (versionId: string) => Promise<void>
  onReject: (versionId: string, reason: string) => Promise<void>
  onPublish: (versionId: string) => Promise<void>
  onPause: () => Promise<void>
  onResume: () => Promise<void>
  onArchive: () => Promise<void>
  onForkVersion: (sourceVersionId: string) => Promise<void>
  renderRulesTab?: (version: any) => React.ReactNode
  renderRewardsTab?: (version: any) => React.ReactNode
  renderScopeTab?: (version: any) => React.ReactNode
  renderStackingTab?: () => React.ReactNode
}

export function PromotionDetailsTabs({
  promotion,
  currentEmployeeId = null,
  canBypassSod = false,
  onSubmit,
  onApprove,
  onReject,
  onPublish,
  onPause,
  onResume,
  onArchive,
  onForkVersion,
  renderRulesTab,
  renderRewardsTab,
  renderScopeTab,
  renderStackingTab,
}: PromotionDetailsTabsProps) {
  const { t, i18n } = useTranslation('promotions')
  const [activeTab, setActiveTab] = useState<
    'overview' | 'conditions' | 'rewards' | 'scope' | 'stacking' | 'versions'
  >('overview')
  const [rejectReason, setRejectReason] = useState('')
  const [busyAction, setBusyAction] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const versions: any[] = promotion?.versions ?? []
  const currentVersion = versions[0]

  const normalizedCurrentEmpId = currentEmployeeId != null ? String(currentEmployeeId) : null
  const submittedBy =
    currentVersion?.submittedByEmployeeId != null
      ? String(currentVersion.submittedByEmployeeId)
      : null
  const createdBy =
    currentVersion?.createdByEmployeeId != null
      ? String(currentVersion.createdByEmployeeId)
      : null
  const isSubmitter = Boolean(
    normalizedCurrentEmpId &&
      ((submittedBy != null && submittedBy === normalizedCurrentEmpId) ||
        (submittedBy == null && createdBy != null && createdBy === normalizedCurrentEmpId))
  )
  const isBlockedBySod =
    currentVersion?.status === 'PENDING_APPROVAL' && isSubmitter && !canBypassSod

  const runAction = async (fn: () => Promise<void>) => {
    setBusyAction(true)
    setActionError(null)
    try {
      await fn()
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t('details.errActionFailed')
      )
    } finally {
      setBusyAction(false)
    }
  }

  const tabs = [
    { id: 'overview', label: t('details.tabOverview') },
    { id: 'conditions', label: t('details.tabConditions') },
    { id: 'rewards', label: t('details.tabRewards') },
    { id: 'scope', label: t('details.tabScope') },
    { id: 'stacking', label: t('details.tabStacking') },
    { id: 'versions', label: t('details.tabVersions', { count: versions.length }) },
  ] as const

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm px-2 py-0.5 rounded bg-muted">
                {promotion.code}
              </span>
              <PromotionStatusBadge status={promotion.status} />
              {currentVersion && (
                <Badge variant="outline" className="gap-1">
                  {currentVersion.isLocked ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Unlock className="h-3 w-3" />
                  )}
                  v{currentVersion.versionNumber}
                </Badge>
              )}
            </div>
            <CardTitle className="text-2xl">{promotion.name}</CardTitle>
            {promotion.description && (
              <p className="text-sm text-muted-foreground">{promotion.description}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {currentVersion &&
              (currentVersion.status === 'DRAFT' || currentVersion.status === 'REJECTED') && (
                <PermissionGate permission="promotions.promotion.submit">
                  <Button
                    disabled={busyAction}
                    onClick={() => runAction(() => onSubmit(String(currentVersion.id)))}
                    className="gap-1.5"
                  >
                    <Send className="h-4 w-4" />
                    {t('details.submitForApproval')}
                  </Button>
                </PermissionGate>
              )}

            {currentVersion && currentVersion.status === 'PENDING_APPROVAL' && (
              <PermissionGate permission="promotions.promotion.approve">
                <Button
                  variant="default"
                  disabled={busyAction || isBlockedBySod}
                  title={
                    isBlockedBySod
                      ? t('details.sodSelfApproveTooltip')
                      : undefined
                  }
                  onClick={() => runAction(() => onApprove(String(currentVersion.id)))}
                  className="gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {t('details.approve')}
                </Button>
              </PermissionGate>
            )}

            {currentVersion && currentVersion.status === 'APPROVED' && (
              <PermissionGate permission="promotions.promotion.publish">
                <Button
                  disabled={busyAction}
                  onClick={() => runAction(() => onPublish(String(currentVersion.id)))}
                  className="gap-1.5"
                >
                  <Rocket className="h-4 w-4" />
                  {t('details.publishAndLock')}
                </Button>
              </PermissionGate>
            )}

            {promotion.status === 'ACTIVE' && (
              <PermissionGate permission="promotions.promotion.pause">
                <Button
                  variant="outline"
                  disabled={busyAction}
                  onClick={() => runAction(onPause)}
                  className="gap-1.5"
                >
                  <Pause className="h-4 w-4" />
                  {t('details.pause')}
                </Button>
              </PermissionGate>
            )}

            {promotion.status === 'PAUSED' && (
              <PermissionGate permission="promotions.promotion.pause">
                <Button
                  variant="outline"
                  disabled={busyAction}
                  onClick={() => runAction(onResume)}
                  className="gap-1.5"
                >
                  <Play className="h-4 w-4" />
                  {t('details.resume')}
                </Button>
              </PermissionGate>
            )}

            {currentVersion?.isLocked && (
              <PermissionGate permission="promotions.promotion.version">
                <Button
                  variant="secondary"
                  disabled={busyAction}
                  onClick={() => runAction(() => onForkVersion(String(currentVersion.id)))}
                  className="gap-1.5"
                >
                  <GitBranch className="h-4 w-4" />
                  {t('details.forkNewVersion')}
                </Button>
              </PermissionGate>
            )}

            {promotion.status !== 'ACTIVE' && promotion.status !== 'ARCHIVED' && (
              <PermissionGate permission="promotions.promotion.archive">
                <Button
                  variant="ghost"
                  disabled={busyAction}
                  onClick={() => runAction(onArchive)}
                  className="gap-1.5"
                >
                  <Archive className="h-4 w-4" />
                  {t('details.archive')}
                </Button>
              </PermissionGate>
            )}
          </div>
        </CardHeader>
      </Card>

      {actionError && (
        <Alert variant="destructive" className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              <AlertTitle>{t('details.actionFailedTitle')}</AlertTitle>
              <AlertDescription>{actionError}</AlertDescription>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0 shrink-0"
            onClick={() => setActionError(null)}
            aria-label={t('common.dismissError')}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </Alert>
      )}

      {isBlockedBySod && (
        <Alert variant="warning">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>{t('details.sodTitle')}</AlertTitle>
          <AlertDescription>
            {t('details.sodDesc')}
          </AlertDescription>
        </Alert>
      )}

      {currentVersion?.status === 'PENDING_APPROVAL' && isSubmitter && canBypassSod && (
        <Alert className="border-blue-500/30 bg-blue-500/10 text-blue-800 dark:text-blue-200 [&>svg]:text-blue-600 dark:[&>svg]:text-blue-400">
          <ShieldCheck className="h-4 w-4" />
          <AlertTitle>{t('details.sodBypassTitle')}</AlertTitle>
          <AlertDescription>
            {t('details.sodBypassDesc')}
          </AlertDescription>
        </Alert>
      )}

      {currentVersion?.status === 'PENDING_APPROVAL' && (
        <PermissionGate permission="promotions.promotion.reject">
          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardContent className="pt-4 flex flex-col sm:flex-row gap-2">
              <input
                className="flex-1 h-9 rounded-md border border-input bg-background px-3 text-sm"
                placeholder={t('details.rejectPlaceholder')}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
              <Button
                variant="destructive"
                disabled={busyAction || rejectReason.trim().length < 3}
                onClick={() =>
                  runAction(() => onReject(String(currentVersion.id), rejectReason.trim()))
                }
              >
                {t('details.rejectBtn')}
              </Button>
            </CardContent>
          </Card>
        </PermissionGate>
      )}

      <div className="flex flex-wrap gap-2 border-b pb-2">
        {tabs.map((tab) => (
          <Button
            key={tab.id}
            size="sm"
            variant={activeTab === tab.id ? 'default' : 'ghost'}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-muted-foreground">{t('details.cardConfiguration')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>{t('details.typeLabel')} <strong>{t(`types.${promotion.promotionType}`, { defaultValue: promotion.promotionType })}</strong></div>
              <div>{t('details.priorityLabel')} <strong>{promotion.priority}</strong></div>
              <div>{t('details.stackableLabel')} <strong>{promotion.isStackable ? t('common.yes') : t('common.no')}</strong></div>
              <div>{t('details.exclusiveLabel')} <strong>{promotion.isExclusive ? t('common.yes') : t('common.no')}</strong></div>
              <div>{t('details.returnPolicyLabel')} <strong>{t(`returnPolicies.${promotion.returnPolicy}`, { defaultValue: promotion.returnPolicy })}</strong></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-muted-foreground">{t('details.cardSchedule')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>{t('details.validFromLabel')} <strong>{formatLocaleDateTime(promotion.validFrom, i18n.language)}</strong></div>
              <div>{t('details.validToLabel')} <strong>{formatLocaleDateTime(promotion.validTo, i18n.language)}</strong></div>
              <div>{t('details.timezoneLabel')} <strong>{promotion.timezone}</strong></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-muted-foreground">{t('details.cardBudgets')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>
                {t('details.usesLabel')} <strong>{promotion.currentTotalUses}</strong> /{' '}
                {promotion.maxTotalUses ?? t('common.unlimited')}
              </div>
              <div>
                {t('details.perCustomerLimitLabel')} <strong>{promotion.maxUsesPerCustomer ?? t('common.unlimited')}</strong>
              </div>
              <div>
                {t('details.discountSpentLabel')} <strong>${String(promotion.currentDiscountSpent)}</strong> /{' '}
                {promotion.maxTotalDiscountBudget ? `$${promotion.maxTotalDiscountBudget}` : t('common.unlimited')}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'conditions' && (
        <Card>
          <CardContent className="pt-6">
            {renderRulesTab ? (
              renderRulesTab(currentVersion)
            ) : (
              <ConditionBuilder
                readOnly
                value={
                  currentVersion?.conditionGroups?.[0] ?? {
                    logicalOperator: 'AND',
                    conditions: [],
                    childGroups: [],
                  }
                }
                onChange={() => {}}
              />
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'rewards' && (
        <Card>
          <CardContent className="pt-6">
            {renderRewardsTab ? (
              renderRewardsTab(currentVersion)
            ) : (
              <RewardBuilder
                readOnly
                rewards={currentVersion?.rewards ?? []}
                onChange={() => {}}
              />
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'scope' && (
        <Card>
          <CardContent className="pt-6">
            {renderScopeTab ? (
              renderScopeTab(currentVersion)
            ) : (
              <ScopeChannelSelector
                readOnly
                selectedChannels={(currentVersion?.channels ?? []).map((c: any) => c.channel)}
                onToggleChannel={() => {}}
              />
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'stacking' && (
        <Card>
          <CardContent className="pt-6">
            {renderStackingTab ? (
              renderStackingTab()
            ) : (
              <pre className="text-xs bg-muted p-4 rounded-md overflow-x-auto">
                {JSON.stringify(
                  {
                    exclusions: promotion.exclusions ?? [],
                    stackingRules: promotion.stackingRules ?? [],
                  },
                  null,
                  2
                )}
              </pre>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'versions' && (
        <div className="space-y-3">
          {versions.map((v) => (
            <Card key={v.id}>
              <CardContent className="py-4 flex items-center justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold">v{v.versionNumber}</span>
                    <PromotionStatusBadge status={v.status} />
                    <Badge variant="outline">{v.isLocked ? t('details.lockedSnapshot') : t('details.editable')}</Badge>
                  </div>
                  {v.notes && <p className="text-xs text-muted-foreground">{v.notes}</p>}
                  {v.rejectionReason && (
                    <p className="text-xs text-destructive">{t('details.rejectedReasonPrefix', { reason: v.rejectionReason })}</p>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">
                  {formatLocaleDateTime(v.createdAt, i18n.language)}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
