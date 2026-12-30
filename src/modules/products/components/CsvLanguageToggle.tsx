import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { CsvLanguage } from '../utils/csv-headers'

interface CsvLanguageToggleProps {
  value: CsvLanguage
  onChange: (next: CsvLanguage) => void
  disabled?: boolean
  id?: string
  className?: string
}

export function CsvLanguageToggle({
  value,
  onChange,
  disabled = false,
  id,
  className,
}: CsvLanguageToggleProps) {
  const { t } = useTranslation()

  const options: Array<{ code: CsvLanguage; label: string }> = [
    { code: 'en', label: t('products.importExportPage.langEnglish') },
    { code: 'ar', label: t('products.importExportPage.langArabic') },
  ]

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={t('products.importExportPage.csvLanguageLabel')}
      className={cn(
        'inline-flex items-center gap-0.5 rounded-lg border bg-muted p-0.5 shrink-0',
        disabled && 'opacity-50 pointer-events-none',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-7 w-7 items-center justify-center text-muted-foreground"
      >
        <Languages className="h-3.5 w-3.5" />
      </span>
      {options.map((opt) => {
        const isActive = value === opt.code
        return (
          <button
            key={opt.code}
            type="button"
            role="radio"
            aria-checked={isActive}
            disabled={disabled}
            onClick={() => onChange(opt.code)}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
              isActive
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
