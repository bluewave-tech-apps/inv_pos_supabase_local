import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Loader2, ShieldAlert, UserCheck } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Label } from '@/components/ui/label'
import { useEligibleRefundApprovers } from '../../api/useRefunds'
import type { AssignedRefundApproverInput, RefundType } from '../../types/refund.types'

interface RefundApproverSelectorProps {
  branchId: string
  totalAmount: string
  refundType: RefundType
  isWithoutInvoice: boolean
  hasPolicyOverride: boolean
  approvalLevelsRequired: number
  reasonsRequiringApproval: string[]
  currencyCode?: string
  assignedApprovers: AssignedRefundApproverInput[]
  onSelectApprover: (level: number, employeeId: string) => void
  error?: string
  disabled?: boolean
}

const APPROVAL_REASON_TEXT: Record<string, { en: string; ar: string }> = {
  REASON_REQUIRES_APPROVAL: {
    en: 'Selected refund reason requires supervisor approval.',
    ar: 'سبب الاسترداد المحدد يتطلب اعتماد المشرف.',
  },
  AMOUNT_EXCEEDS_AUTO_LIMIT: {
    en: 'Refund total exceeds the policy auto-approval monetary threshold.',
    ar: 'إجمالي الاسترداد يتجاوز حد الاعتماد التلقائي في السياسة.',
  },
  WITHOUT_INVOICE_EXCEPTION: {
    en: 'Without-invoice exception refunds require authorized manager approval.',
    ar: 'استرداد بدون فاتورة أصلية يتطلب اعتماد مدير مخول.',
  },
  WITHOUT_RETURN_EXCEPTION: {
    en: 'Refund without physical return requires exception approval.',
    ar: 'الاسترداد بدون إرجاع فعلي يتطلب اعتماد استثناء.',
  },
  RETURN_WINDOW_EXCEEDED: {
    en: 'Original invoice is outside the standard return window.',
    ar: 'الفاتورة الأصلية تجاوزت مدة الإرجاع القياسية.',
  },
  POLICY_OVERRIDE_APPLIED: {
    en: 'Policy override applied — supervisor sign-off required.',
    ar: 'تم تطبيق تجاوز السياسة — يتطلب اعتماد المشرف.',
  },
}

export function RefundApproverSelector({
  branchId,
  totalAmount,
  refundType,
  isWithoutInvoice,
  hasPolicyOverride,
  approvalLevelsRequired,
  reasonsRequiringApproval,
  currencyCode = 'EGP',
  assignedApprovers,
  onSelectApprover,
  error,
  disabled = false,
}: RefundApproverSelectorProps) {
  const { t, i18n } = useTranslation('refunds')
  const isAr = i18n.language === 'ar'
  const levelsCount = Math.max(1, approvalLevelsRequired)

  const {
    data: eligibleApprovers,
    isLoading,
    isError,
  } = useEligibleRefundApprovers(
    branchId
      ? {
          branchId,
          totalAmount: Number(totalAmount || 0) >= 0 ? String(totalAmount || '0') : '0',
          refundType,
          isWithoutInvoice,
          hasPolicyOverride,
          approvalLevelsRequired: levelsCount,
        }
      : null,
    Boolean(branchId),
  )

  const selectedMap = useMemo(() => {
    const map = new Map<number, string>()
    for (const item of assignedApprovers) {
      if (item.approverEmployeeId) {
        map.set(item.approvalLevel, item.approverEmployeeId)
      }
    }
    return map
  }, [assignedApprovers])

  const levelIndices = useMemo(
    () => Array.from({ length: levelsCount }, (_, idx) => idx + 1),
    [levelsCount],
  )

  return (
    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-amber-500" />
          <h4 className="text-sm font-semibold">
            {t('approvalAssignment.title', 'Assign Authorized Approver(s)')}
          </h4>
        </div>
        <Badge variant="warning">
          {levelsCount === 1
            ? t('approvalAssignment.singleLevelBadge', '1 Approval Level')
            : t('approvalAssignment.multiLevelBadge', '{{count}} Approval Levels', {
                count: levelsCount,
              })}
        </Badge>
      </div>

      {reasonsRequiringApproval.length > 0 && (
        <Alert variant="warning">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>{t('approvalAssignment.whyTitle', 'Why approval is required')}</AlertTitle>
          <AlertDescription>
            <ul className="list-disc ps-4 space-y-0.5 mt-1">
              {reasonsRequiringApproval.map((code) => (
                <li key={code}>
                  {isAr
                    ? (APPROVAL_REASON_TEXT[code]?.ar ?? code)
                    : (APPROVAL_REASON_TEXT[code]?.en ?? code)}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {isLoading ? (
        <div className="flex items-center gap-2 h-10 px-3 text-xs text-muted-foreground border rounded-md bg-background/60">
          <Loader2 className="h-4 w-4 animate-spin text-primary-text" />
          <span>
            {t(
              'approvalAssignment.loading',
              'Finding eligible employees with required approval permissions...',
            )}
          </span>
        </div>
      ) : isError ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            {t(
              'approvalAssignment.loadError',
              'Could not load eligible approvers. Please try again.',
            )}
          </AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-3">
          {levelIndices.map((level) => {
            const currentValue = selectedMap.get(level) ?? ''
            const chosenByOtherLevels = new Set(
              Array.from(selectedMap.entries())
                .filter(([lvl]) => lvl !== level)
                .map(([, empId]) => empId),
            )

            const levelApprovers = (eligibleApprovers ?? []).filter((emp) =>
              emp.eligibleForLevels.includes(level),
            )

            const options: ComboboxOption[] = levelApprovers.map((emp) => {
              const limitLabel =
                emp.maxRefundAmountLimit === null
                  ? t('approvalAssignment.unlimited', 'Unlimited')
                  : `${t('approvalAssignment.limitUpTo', 'Up to')} ${emp.maxRefundAmountLimit.toLocaleString()} ${currencyCode}`
              const roleLabel =
                emp.roleNames.length > 0 ? emp.roleNames.join(', ') : emp.roleKeys.join(', ')
              const isUsedElsewhere = chosenByOtherLevels.has(emp.employeeId)

              return {
                value: emp.employeeId,
                label: `${emp.fullName} (${emp.employeeNumber})`,
                subLabel: `${emp.jobTitle || roleLabel || 'Approver'} • ${emp.email}`,
                badge: isUsedElsewhere
                  ? t('approvalAssignment.assignedOtherLevel', 'Selected in another level')
                  : limitLabel,
                disabled: isUsedElsewhere,
                keywords: [
                  emp.fullName,
                  emp.employeeNumber,
                  emp.email,
                  ...emp.roleNames,
                  ...emp.roleKeys,
                ],
              }
            })

            const isMissingSelection = !currentValue

            return (
              <div key={level} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-medium">
                    {level === 1
                      ? t('approvalAssignment.level1Label', 'Level 1 Approver')
                      : t('approvalAssignment.levelNLabel', 'Level {{level}} Senior Approver', {
                          level,
                        })}
                    <span className="text-destructive ms-1">*</span>
                  </Label>
                  {level >= 2 && (
                    <span className="text-[11px] text-muted-foreground">
                      {t(
                        'approvalAssignment.highValuePermHint',
                        'Requires refunds.approval.approve_high_value',
                      )}
                    </span>
                  )}
                </div>

                {levelApprovers.length === 0 ? (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      {level >= 2
                        ? t(
                            'approvalAssignment.noEligibleHighValue',
                            'No other active employee in this branch has high-value approval permission and sufficient refund limit.',
                          )
                        : t(
                            'approvalAssignment.noEligibleLevel1',
                            'No other active employee in this branch has the required approval permissions and monetary limit.',
                          )}
                    </AlertDescription>
                  </Alert>
                ) : (
                  <Combobox
                    id={`approver-level-${level}`}
                    options={options}
                    value={currentValue}
                    onChange={(val) => onSelectApprover(level, val)}
                    disabled={disabled}
                    allowClear={false}
                    placeholder={t(
                      'approvalAssignment.selectPlaceholder',
                      'Select authorized employee...',
                    )}
                    searchPlaceholder={t(
                      'approvalAssignment.searchPlaceholder',
                      'Search employee by name, #, role or email...',
                    )}
                    emptyText={t(
                      'approvalAssignment.noMatch',
                      'No eligible approvers match your search.',
                    )}
                    error={Boolean(error && isMissingSelection)}
                  />
                )}
              </div>
            )
          })}
        </div>
      )}

      {error && <p className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  )
}
