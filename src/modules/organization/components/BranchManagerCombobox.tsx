/**
 * Branch Manager Combobox Selector
 * Displays active eligible company employees with status badges and 1:1 assignment restrictions
 * @module modules/organization/components/BranchManagerCombobox
 */

import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { useEligibleBranchManagers } from '../hooks/useBranchManagers'
import { AlertTriangle, Loader2, UserCheck } from 'lucide-react'

interface BranchManagerComboboxProps {
  companyId: string
  currentBranchId?: string
  value?: string | null
  onChange: (value: string) => void
  disabled?: boolean
  allowClear?: boolean
  placeholder?: string
  error?: boolean
  id?: string
}

export const BranchManagerCombobox: React.FC<BranchManagerComboboxProps> = ({
  companyId,
  currentBranchId,
  value,
  onChange,
  disabled = false,
  allowClear = false,
  placeholder,
  error = false,
  id,
}) => {
  const { t } = useTranslation()
  const { data: eligibleManagers, isLoading, isError } = useEligibleBranchManagers(
    companyId,
    currentBranchId
  )

  const defaultPlaceholder = t(
    'lookups.pages.branches.selectManager',
    'Select active branch manager...'
  )

  const options: ComboboxOption[] = useMemo(() => {
    if (!eligibleManagers) return []

    return eligibleManagers.map((emp) => {
      const isCurrent = currentBranchId && emp.assignedBranchId === currentBranchId
      const isAssignedElsewhere = Boolean(emp.isAssignedElsewhere)

      let badge: string | undefined
      if (isCurrent) {
        badge = t('lookups.pages.branches.currentManagerBadge', 'Current Manager')
      } else if (isAssignedElsewhere) {
        badge = emp.assignedBranchCode
          ? `${t('lookups.pages.branches.assignedBadge', 'Manages')} ${emp.assignedBranchCode}`
          : t('lookups.pages.branches.assignedElsewhereBadge', 'Assigned elsewhere')
      } else {
        badge = t('lookups.pages.branches.availableBadge', 'Available')
      }

      return {
        value: emp.id,
        label: `${emp.fullName} (${emp.employeeNumber})`,
        subLabel: `${emp.jobTitle || t('lookups.pages.branches.staffFallback')} • ${emp.email}`,
        badge,
        disabled: isAssignedElsewhere,
        keywords: [emp.firstName, emp.lastName, emp.employeeNumber, emp.email, emp.jobTitle || ''],
      }
    })
  }, [eligibleManagers, currentBranchId, t])

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 h-9 px-3 text-xs text-muted-foreground border rounded-md bg-muted/40">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary-text" />
        <span>{t('lookups.pages.branches.loadingManagers', 'Loading eligible employees...')}</span>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex items-center gap-2 h-9 px-3 text-xs text-destructive border border-destructive/30 rounded-md bg-destructive/10">
        <AlertTriangle className="h-3.5 w-3.5" />
        <span>{t('lookups.pages.branches.errorLoadingManagers', 'Failed to load eligible managers')}</span>
      </div>
    )
  }

  return (
    <div className="space-y-1">
      <Combobox
        id={id}
        options={options}
        value={value}
        onChange={onChange}
        disabled={disabled}
        allowClear={allowClear}
        placeholder={placeholder || defaultPlaceholder}
        searchPlaceholder={t('lookups.pages.branches.searchManagers', 'Search by name, employee # or email...')}
        emptyText={t('lookups.pages.branches.noEligibleManagers', 'No active eligible employees found in this company.')}
        error={error}
      />
      {options.length === 0 && !disabled && (
        <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          {t(
            'lookups.pages.branches.noEligibleWarning',
            'No active, authenticated employees available in this company.'
          )}
        </p>
      )}
    </div>
  )
}
