import React, { useState } from 'react'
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
        err instanceof Error ? err.message : 'Failed to complete promotion action.'
      )
    } finally {
      setBusyAction(false)
    }
  }

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'conditions', label: 'Conditions' },
    { id: 'rewards', label: 'Rewards' },
    { id: 'scope', label: 'Scope & Channels' },
    { id: 'stacking', label: 'Stacking & Exclusions' },
    { id: 'versions', label: `Versions (${versions.length})` },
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
                    Submit for Approval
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
                      ? 'Segregation of Duties: submitter cannot self-approve this promotion'
                      : undefined
                  }
                  onClick={() => runAction(() => onApprove(String(currentVersion.id)))}
                  className="gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve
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
                  Publish & Lock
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
                  Pause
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
                  Resume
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
                  Fork New Draft Version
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
                  Archive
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
              <AlertTitle>Action Failed</AlertTitle>
              <AlertDescription>{actionError}</AlertDescription>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0 shrink-0"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </Alert>
      )}

      {isBlockedBySod && (
        <Alert variant="warning">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Segregation of Duties Notice</AlertTitle>
          <AlertDescription>
            You submitted this promotion version for approval. To preserve governance integrity,
            another authorized approver must review and approve it.
          </AlertDescription>
        </Alert>
      )}

      {currentVersion?.status === 'PENDING_APPROVAL' && isSubmitter && canBypassSod && (
        <Alert className="border-blue-500/30 bg-blue-500/10 text-blue-800 dark:text-blue-200 [&>svg]:text-blue-600 dark:[&>svg]:text-blue-400">
          <ShieldCheck className="h-4 w-4" />
          <AlertTitle>Segregation of Duties Bypass Authorized</AlertTitle>
          <AlertDescription>
            You submitted this promotion version. Your role holds{' '}
            <code>promotions.promotion.bypass_sod</code>; self-approval will be explicitly recorded
            in the audit trail.
          </AlertDescription>
        </Alert>
      )}

      {currentVersion?.status === 'PENDING_APPROVAL' && (
        <PermissionGate permission="promotions.promotion.reject">
          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardContent className="pt-4 flex flex-col sm:flex-row gap-2">
              <input
                className="flex-1 h-9 rounded-md border border-input bg-background px-3 text-sm"
                placeholder="Rejection reason if declining approval..."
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
                Reject Promotion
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
              <CardTitle className="text-sm text-muted-foreground">Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>Type: <strong>{promotion.promotionType}</strong></div>
              <div>Priority: <strong>{promotion.priority}</strong></div>
              <div>Stackable: <strong>{promotion.isStackable ? 'Yes' : 'No'}</strong></div>
              <div>Exclusive: <strong>{promotion.isExclusive ? 'Yes' : 'No'}</strong></div>
              <div>Return Policy: <strong>{promotion.returnPolicy}</strong></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-muted-foreground">Schedule</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>Valid From: <strong>{new Date(promotion.validFrom).toLocaleString()}</strong></div>
              <div>Valid To: <strong>{new Date(promotion.validTo).toLocaleString()}</strong></div>
              <div>Timezone: <strong>{promotion.timezone}</strong></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-muted-foreground">Budgets & Usage</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>
                Uses: <strong>{promotion.currentTotalUses}</strong> /{' '}
                {promotion.maxTotalUses ?? 'Unlimited'}
              </div>
              <div>
                Per Customer Limit: <strong>{promotion.maxUsesPerCustomer ?? 'Unlimited'}</strong>
              </div>
              <div>
                Discount Spent: <strong>${String(promotion.currentDiscountSpent)}</strong> /{' '}
                {promotion.maxTotalDiscountBudget ? `$${promotion.maxTotalDiscountBudget}` : 'Unlimited'}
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
                    <Badge variant="outline">{v.isLocked ? 'Locked Snapshot' : 'Editable'}</Badge>
                  </div>
                  {v.notes && <p className="text-xs text-muted-foreground">{v.notes}</p>}
                  {v.rejectionReason && (
                    <p className="text-xs text-destructive">Rejected: {v.rejectionReason}</p>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">
                  {new Date(v.createdAt).toLocaleString()}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
