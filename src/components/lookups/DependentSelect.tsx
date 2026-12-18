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
  const fallbackId = React.useId()
  const selectId = id ?? fallbackId
  const errorId = `${selectId}-error`
  const hintId = `${selectId}-hint`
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

  const describedBy = error
    ? errorId
    : parentValue !== undefined && isParentMissing
      ? hintId
      : undefined

  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-xs sm:text-sm font-semibold text-foreground"
        >
          {label}
          {required && <span className="text-destructive ms-0.5" aria-hidden="true">*</span>}
        </label>
      )}

      <div className="relative">
        <select
          id={selectId}
          name={name}
          value={value !== undefined ? String(value) : ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={isSelectDisabled}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          aria-label={!label ? resolvedPlaceholder : undefined}
          className={cn(
            'flex h-(--control-h) w-full rounded-[8px] border bg-card px-3 py-1 text-base sm:text-sm transition-colors',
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
        <p id={errorId} role="alert" className="text-[11px] text-[var(--status-rose-text)] font-medium">
          {error}
        </p>
      ) : parentValue !== undefined && isParentMissing ? (
        <p id={hintId} className="text-[11px] text-muted-foreground">
          {resolvedParentRequiredMessage}
        </p>
      ) : null}
    </div>
  )
}

