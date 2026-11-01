import React from 'react'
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
  parentRequiredMessage = 'Please select a parent option first',
  placeholder = 'Select an option...',
  error,
  required = false,
  className,
}: DependentSelectProps) {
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
          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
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
            'flex h-9 w-full rounded-md border bg-white dark:bg-[#161d2c] px-3 py-1 text-xs sm:text-sm shadow-sm transition-colors',
            'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-50',
            error
              ? 'border-rose-500 text-rose-900 focus-visible:ring-rose-500 dark:border-rose-500'
              : 'border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100'
          )}
        >
          <option value="">
            {parentValue !== undefined && isParentMissing
              ? parentRequiredMessage
              : placeholder}
          </option>
          {filteredOptions.map((opt) => (
            <option key={String(opt.value)} value={String(opt.value)}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">{error}</p>
      ) : parentValue !== undefined && isParentMissing ? (
        <p className="text-[11px] text-slate-400 dark:text-slate-500">{parentRequiredMessage}</p>
      ) : null}
    </div>
  )
}

