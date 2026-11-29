import React, { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  ClipboardCheck,
  Loader2,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Label } from '@/components/ui/label'
import { useRefundReasons } from '../../api/useRefunds'
import type { RefundReasonDTO } from '../../types/refund.types'

interface RefundReasonSelectorProps {
  value: string
  onChange: (reasonId: string, reason: RefundReasonDTO | null) => void
  error?: string
  required?: boolean
  disabled?: boolean
  id?: string
}

export function RefundReasonSelector({
  value,
  onChange,
  error,
  required = true,
  disabled = false,
  id = 'refund-reason-combobox',
}: RefundReasonSelectorProps) {
  const { t, i18n } = useTranslation('refunds')
  const isAr = i18n.language === 'ar'
  const { data: reasons, isLoading, isError } = useRefundReasons()

  const activeReasons = useMemo(
    () => ((reasons ?? []) as RefundReasonDTO[]).filter((r) => r.isActive),
    [reasons],
  )

  const selectedReason = useMemo(
    () => activeReasons.find((r) => String(r.id) === value) ?? null,
    [activeReasons, value],
  )

  const options: ComboboxOption[] = useMemo(() => {
    return activeReasons.map((r) => {
      const primaryName = isAr ? r.nameAr : r.nameEn
      const secondaryName = isAr ? r.nameEn : r.nameAr
      const flagSummary = [
        r.requiresApproval ? t('reasonFlags.approvalShort', 'Approval') : null,
        r.requiresPhysicalReturn ? t('reasonFlags.returnShort', 'Return') : null,
        r.requiresInspection ? t('reasonFlags.inspectShort', 'Inspect') : null,
      ]
        .filter(Boolean)
        .join(' • ')

      return {
        value: String(r.id),
        label: primaryName,
        subLabel: `${r.code}${secondaryName ? ` — ${secondaryName}` : ''}${flagSummary ? ` • ${flagSummary}` : ''}`,
        badge: r.requiresApproval ? t('reasonFlags.approvalShort', 'Approval') : undefined,
        keywords: [r.code, r.nameEn, r.nameAr, r.description ?? ''],
      }
    })
  }, [activeReasons, isAr, t])

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs font-medium">
          {t('fields.reason', 'Refund Reason')}
          {required && <span className="text-destructive ms-1">*</span>}
        </Label>
        {selectedReason && (
          <span className="font-mono text-[11px] text-muted-foreground">
            {selectedReason.code}
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 h-9 px-3 text-xs text-muted-foreground border rounded-md bg-muted/40">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
          <span>{t('loading.reasons', 'Loading refund reasons...')}</span>
        </div>
      ) : isError ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            {t('errors.loadReasonsFailed', 'Failed to load refund reasons from server.')}
          </AlertDescription>
        </Alert>
      ) : activeReasons.length === 0 ? (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {t('errors.noActiveReasons', 'No active refund reasons are configured yet.')}
            </span>
            <Link to="/refunds/config" className="underline font-semibold">
              {t('actions.configureReasons', 'Configure Reasons')}
            </Link>
          </AlertDescription>
        </Alert>
      ) : (
        <Combobox
          id={id}
          options={options}
          value={value}
          onChange={(nextId) => {
            const matched = activeReasons.find((r) => String(r.id) === nextId) ?? null
            onChange(nextId, matched)
          }}
          disabled={disabled}
          allowClear={!required}
          placeholder={t('placeholders.selectReason', 'Select a refund reason...')}
          searchPlaceholder={t('placeholders.searchReason', 'Search by reason name or code...')}
          emptyText={t('placeholders.noMatchingReason', 'No matching refund reasons found.')}
          error={Boolean(error)}
        />
      )}

      {error && <p className="text-xs font-medium text-destructive">{error}</p>}

      {selectedReason && (
        <div className="rounded-md border border-slate-200 dark:border-[#222d42] bg-slate-50/60 dark:bg-[#0b0e14]/70 p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedReason.requiresApproval ? (
              <Badge variant="warning" className="gap-1">
                <ShieldAlert className="h-3 w-3" />
                {t('reasonFlags.requiresApproval', 'Always Requires Approval')}
              </Badge>
            ) : (
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="h-3 w-3" />
                {t('reasonFlags.autoEligible', 'Eligible for Auto-Approval')}
              </Badge>
            )}

            <Badge variant={selectedReason.requiresPhysicalReturn ? 'info' : 'outline'} className="gap-1">
              <PackageCheck className="h-3 w-3" />
              {selectedReason.requiresPhysicalReturn
                ? t('reasonFlags.requiresReturn', 'Requires Physical Return')
                : t('reasonFlags.noReturnRequired', 'No Physical Return')}
            </Badge>

            <Badge variant={selectedReason.requiresInspection ? 'info' : 'outline'} className="gap-1">
              <ClipboardCheck className="h-3 w-3" />
              {selectedReason.requiresInspection
                ? t('reasonFlags.requiresInspection', 'Requires Inspection')
                : t('reasonFlags.noInspection', 'No Inspection')}
            </Badge>
          </div>
          {selectedReason.description && (
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              {selectedReason.description}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
