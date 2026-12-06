import React from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

export interface SelectOption {
  value: string | number
  label: string
  parentId?: string | number | null
}

export interface DependentSelectProps {
  id?: string
  name?: string
  label?: string
  options: SelectOption[]
  value?: string | number
  onChange: (value: string) => void
  disabled?: boolean
  parentValue?: string | number | null
  parentRequiredMessage?: string
  placeholder?: string
  error?: string
  required?: boolean
  className?: string
}

export function DependentSelect({
  id,
  name,
  label,
  options,
  value,
  onChange,
  disabled = false,
  parentValue,
  parentRequiredMessage,
  placeholder,
  error,
  required = false,
  className,
}: DependentSelectProps) {
  const { t } = useTranslation()
  const resolvedParentRequiredMessage =
    parentRequiredMessage ?? t('lookups.select.parentRequired', 'Please select a parent option first')
  const resolvedPlaceholder = placeholder ?? t('lookups.select.placeholder', 'Select an option...')
  // If parentValue is provided (or expected), filter options that match parentId
  const isParentMissing = parentValue === undefined || parentValue === null || parentValue === ''
  const isSelectDisabled = disabled || (parentValue !== undefined && isParentMissing)

  const filteredOptions = React.useMemo(() => {
    if (parentValue === undefined) return options
    if (isParentMissing) return []
    return options.filter((opt) => String(opt.parentId) === String(parentValue))
  }, [options, parentValue, isParentMissing])

  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold text-foreground"
        >
          {label}
          {required && <span className="text-destructive ms-0.5">*</span>}
        </label>
      )}

      <div className="relative">
        <select
          id={id}
          name={name}
          value={value !== undefined ? String(value) : ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={isSelectDisabled}
          className={cn(
            'flex h-9 w-full rounded-[8px] border bg-card px-3 py-1 text-xs sm:text-sm transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
            error
              ? 'border-destructive text-destructive focus-visible:ring-destructive'
              : 'border-input text-foreground'
          )}
        >
          <option value="">
            {parentValue !== undefined && isParentMissing
              ? resolvedParentRequiredMessage
              : resolvedPlaceholder}
          </option>
          {filteredOptions.map((opt) => (
            <option key={String(opt.value)} value={String(opt.value)}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <p className="text-[11px] text-[var(--status-rose-text)] font-medium">{error}</p>
      ) : parentValue !== undefined && isParentMissing ? (
        <p className="text-[11px] text-muted-foreground">{resolvedParentRequiredMessage}</p>
      ) : null}
    </div>
  )
}

