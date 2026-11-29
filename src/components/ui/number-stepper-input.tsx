import * as React from 'react'
import Decimal from 'decimal.js'
import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export interface NumberStepperInputProps {
  value: number | string
  onChange: (value: string) => void
  min?: number
  max?: number
  step?: number
  precision?: number
  disabled?: boolean
  size?: 'sm' | 'default'
  className?: string
  inputClassName?: string
  ariaLabel?: string
  id?: string
  placeholder?: string
}

function parseSafeDecimal(raw: number | string | undefined | null): Decimal | null {
  if (raw === undefined || raw === null) return null
  const str = String(raw).trim()
  if (!str || str === '-' || str === '.' || str === '-.') return null
  try {
    const dec = new Decimal(str)
    return dec.isFinite() ? dec : null
  } catch {
    return null
  }
}

function clampDecimal(dec: Decimal, min?: number, max?: number): Decimal {
  let result = dec
  if (min !== undefined && Number.isFinite(min)) {
    const minDec = new Decimal(min)
    if (result.lessThan(minDec)) result = minDec
  }
  if (max !== undefined && Number.isFinite(max)) {
    const maxDec = new Decimal(max)
    if (result.greaterThan(maxDec)) result = maxDec
  }
  return result
}

function formatCommittedDecimal(dec: Decimal, precision?: number): string {
  if (precision !== undefined && precision >= 0) {
    if (precision === 0) {
      return dec.isInteger() ? dec.toFixed(0) : dec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()
    }
    return dec.toDecimalPlaces(precision, Decimal.ROUND_HALF_UP).toFixed(precision)
  }
  // Clean trimming of trailing decimal zeroes (e.g. "10.0000" -> "10", "1.5000" -> "1.5")
  return dec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()
}

export function NumberStepperInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  precision,
  disabled = false,
  size = 'default',
  className,
  inputClassName,
  ariaLabel,
  id,
  placeholder,
}: NumberStepperInputProps) {
  const [isFocused, setIsFocused] = React.useState(false)
  const [draft, setDraft] = React.useState(() => {
    const parsed = parseSafeDecimal(value)
    return parsed ? formatCommittedDecimal(parsed, precision) : ''
  })

  // Keep local draft synced when external value changes while unfocused
  React.useEffect(() => {
    if (!isFocused) {
      const parsed = parseSafeDecimal(value)
      setDraft(parsed ? formatCommittedDecimal(parsed, precision) : '')
    }
  }, [value, precision, isFocused])

  const externalNumeric = parseSafeDecimal(value)
  const currentNumeric = isFocused
    ? (parseSafeDecimal(draft) ?? externalNumeric ?? new Decimal(min ?? 0))
    : (externalNumeric ?? new Decimal(min ?? 0))

  const isAtMin = min !== undefined && currentNumeric.lessThanOrEqualTo(min)
  const isAtMax = max !== undefined && currentNumeric.greaterThanOrEqualTo(max)

  const commitDecimal = (nextDec: Decimal) => {
    const clamped = clampDecimal(nextDec, min, max)
    const formatted = formatCommittedDecimal(clamped, precision)
    setDraft(formatted)
    onChange(formatted)
  }

  const handleStep = (direction: 1 | -1) => {
    if (disabled) return
    const base = parseSafeDecimal(isFocused ? draft : value) ?? new Decimal(min ?? 0)
    const delta = new Decimal(step).times(direction)
    commitDecimal(base.plus(delta))
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    const allowNegative = min !== undefined && min < 0
    const pattern = allowNegative ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/
    if (raw === '' || pattern.test(raw)) {
      setDraft(raw)
    }
  }

  const handleBlur = () => {
    setIsFocused(false)
    const parsed = parseSafeDecimal(draft)
    if (!parsed) {
      const fallback = new Decimal(min ?? 0)
      commitDecimal(fallback)
      return
    }
    commitDecimal(parsed)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      const parsed = parseSafeDecimal(draft) ?? new Decimal(min ?? 0)
      commitDecimal(parsed)
      e.currentTarget.blur()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      const parsed = parseSafeDecimal(value)
      setDraft(parsed ? formatCommittedDecimal(parsed, precision) : '')
      setIsFocused(false)
      e.currentTarget.blur()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      handleStep(1)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      handleStep(-1)
    }
  }

  const controlHeight = size === 'sm' ? 'h-8' : 'h-9'
  const buttonSizeClass = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9'

  return (
    <div className={cn('flex items-center gap-1 w-full min-w-0', className)}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={disabled || isAtMin}
        onClick={() => handleStep(-1)}
        aria-label={ariaLabel ? `Decrease ${ariaLabel}` : 'Decrease value'}
        className={cn(buttonSizeClass, 'shrink-0')}
      >
        <Minus className="h-3.5 w-3.5" />
      </Button>

      <Input
        id={id}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={isFocused ? draft : (() => {
          const parsed = parseSafeDecimal(value)
          return parsed ? formatCommittedDecimal(parsed, precision) : ''
        })()}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onFocus={(e) => {
          setIsFocused(true)
          const parsed = parseSafeDecimal(value)
          setDraft(parsed ? formatCommittedDecimal(parsed, precision) : '')
          e.currentTarget.select()
        }}
        onChange={handleInputChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={cn(
          controlHeight,
          'min-w-0 flex-1 text-center font-mono tabular-nums px-1.5 text-xs',
          inputClassName,
        )}
      />

      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={disabled || isAtMax}
        onClick={() => handleStep(1)}
        aria-label={ariaLabel ? `Increase ${ariaLabel}` : 'Increase value'}
        className={cn(buttonSizeClass, 'shrink-0')}
      >
        <Plus className="h-3.5 w-3.5" />
      </Button>
    </div>
  )
}
