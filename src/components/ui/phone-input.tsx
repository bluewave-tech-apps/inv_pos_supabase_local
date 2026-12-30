import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, Phone, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useCompanyCountry } from '@/modules/organization/hooks/useCompanyContext'

export interface CountryItem {
  iso2: string
  name: string
  dialCode: string
  flag: string
}

export const COUNTRIES: CountryItem[] = [
  { iso2: 'EG', name: 'Egypt', dialCode: '+20', flag: '🇪🇬' },
  { iso2: 'SA', name: 'Saudi Arabia', dialCode: '+966', flag: '🇸🇦' },
  { iso2: 'AE', name: 'United Arab Emirates', dialCode: '+971', flag: '🇦🇪' },
  { iso2: 'KW', name: 'Kuwait', dialCode: '+965', flag: '🇰🇼' },
  { iso2: 'QA', name: 'Qatar', dialCode: '+974', flag: '🇶🇦' },
  { iso2: 'BH', name: 'Bahrain', dialCode: '+973', flag: '🇧🇭' },
  { iso2: 'OM', name: 'Oman', dialCode: '+968', flag: '🇴🇲' },
  { iso2: 'JO', name: 'Jordan', dialCode: '+962', flag: '🇯🇴' },
  { iso2: 'US', name: 'United States', dialCode: '+1', flag: '🇺🇸' },
  { iso2: 'GB', name: 'United Kingdom', dialCode: '+44', flag: '🇬🇧' },
  { iso2: 'DE', name: 'Germany', dialCode: '+49', flag: '🇩🇪' },
  { iso2: 'FR', name: 'France', dialCode: '+33', flag: '🇫🇷' },
  { iso2: 'IT', name: 'Italy', dialCode: '+39', flag: '🇮🇹' },
  { iso2: 'ES', name: 'Spain', dialCode: '+34', flag: '🇪🇸' },
  { iso2: 'TR', name: 'Turkey', dialCode: '+90', flag: '🇹🇷' },
  { iso2: 'CA', name: 'Canada', dialCode: '+1', flag: '🇨🇦' },
  { iso2: 'CN', name: 'China', dialCode: '+86', flag: '🇨🇳' },
  { iso2: 'IN', name: 'India', dialCode: '+91', flag: '🇮🇳' },
  { iso2: 'JP', name: 'Japan', dialCode: '+81', flag: '🇯🇵' },
  { iso2: 'AU', name: 'Australia', dialCode: '+61', flag: '🇦🇺' },
  { iso2: 'BR', name: 'Brazil', dialCode: '+55', flag: '🇧🇷' },
  { iso2: 'ZA', name: 'South Africa', dialCode: '+27', flag: '🇿🇦' },
  { iso2: 'NG', name: 'Nigeria', dialCode: '+234', flag: '🇳🇬' },
  { iso2: 'KE', name: 'Kenya', dialCode: '+254', flag: '🇰🇪' },
  { iso2: 'LB', name: 'Lebanon', dialCode: '+961', flag: '🇱🇧' },
  { iso2: 'IQ', name: 'Iraq', dialCode: '+964', flag: '🇮🇶' },
  { iso2: 'LY', name: 'Libya', dialCode: '+218', flag: '🇱🇾' },
  { iso2: 'SD', name: 'Sudan', dialCode: '+249', flag: '🇸🇩' },
  { iso2: 'MA', name: 'Morocco', dialCode: '+212', flag: '🇲🇦' },
  { iso2: 'TN', name: 'Tunisia', dialCode: '+216', flag: '🇹🇳' },
  { iso2: 'DZ', name: 'Algeria', dialCode: '+213', flag: '🇩🇿' },
]

export interface PhoneInputProps {
  value?: string | null
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  className?: string
  id?: string
  defaultCountryIso?: string
}

export const PhoneInput: React.FC<PhoneInputProps> = ({
  value,
  onChange,
  placeholder = 'e.g. 1012345678',
  disabled = false,
  invalid = false,
  className,
  id,
  defaultCountryIso,
}) => {
  const { t } = useTranslation()
  const companyCountry = useCompanyCountry()
  const initialIso = defaultCountryIso || companyCountry.iso2 || 'EG'

  // Find country matching initialIso
  const [selectedCountry, setSelectedCountry] = React.useState<CountryItem>(() => {
    return (
      COUNTRIES.find((c) => c.iso2.toUpperCase() === initialIso.toUpperCase()) ||
      COUNTRIES[0]
    )
  })

  const [nationalNumber, setNationalNumber] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const [search, setSearch] = React.useState('')

  // Sync selected country if company country loads later and no manual edit
  React.useEffect(() => {
    if (!value && companyCountry.iso2) {
      const match = COUNTRIES.find(
        (c) => c.iso2.toUpperCase() === companyCountry.iso2.toUpperCase()
      )
      if (match) {
        setSelectedCountry(match)
      }
    }
  }, [companyCountry.iso2, value])

  // Parse incoming value
  React.useEffect(() => {
    if (!value) {
      setNationalNumber('')
      return
    }

    const cleanVal = value.trim()
    if (cleanVal.startsWith('+')) {
      // Find matching dial code
      const matched = COUNTRIES.find((c) => cleanVal.startsWith(c.dialCode))
      if (matched) {
        setSelectedCountry(matched)
        setNationalNumber(cleanVal.slice(matched.dialCode.length).replace(/\s+/g, ''))
        return
      }
    }

    // Otherwise, treat as national number or stripped number
    setNationalNumber(cleanVal.replace(/[^0-9]/g, ''))
  }, [value])

  const handleCountrySelect = (country: CountryItem) => {
    setSelectedCountry(country)
    setOpen(false)
    setSearch('')
    if (nationalNumber) {
      const cleanNational = nationalNumber.replace(/^0+/, '')
      onChange(`${country.dialCode}${cleanNational}`)
    }
  }

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    // Allow only digits
    const cleaned = raw.replace(/[^0-9]/g, '')
    setNationalNumber(cleaned)

    if (cleaned) {
      const cleanNational = cleaned.replace(/^0+/, '')
      onChange(`${selectedCountry.dialCode}${cleanNational}`)
    } else {
      onChange('')
    }
  }

  const filteredCountries = React.useMemo(() => {
    if (!search.trim()) return COUNTRIES
    const q = search.toLowerCase().trim()
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dialCode.includes(q) ||
        c.iso2.toLowerCase().includes(q)
    )
  }, [search])

  return (
    <div className={cn('flex items-center gap-1.5 w-full', className)}>
      {/* Country Selector Popover */}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            aria-label={`${t('common.a11y.countryCode', 'Country calling code')}: ${selectedCountry.name} ${selectedCountry.dialCode}`}
            className="h-(--control-h) px-2.5 rounded-[8px] flex items-center gap-1.5 shrink-0 bg-card border-input hover:bg-surface-subtle text-xs font-mono font-medium focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="text-sm leading-none" aria-hidden="true">{selectedCountry.flag}</span>
            <span className="text-foreground text-xs">{selectedCountry.dialCode}</span>
            <ChevronDown className="h-3 w-3 text-muted-foreground opacity-60" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-0" align="start">
          <div className="p-2 border-b border-border">
            <div className="relative">
              <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <Input
                aria-label={t('common.a11y.searchCountry', 'Search country or calling code')}
                placeholder={t('common.a11y.searchCountry', 'Search country or code...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ps-8 h-8 text-sm sm:text-xs"
                autoFocus
              />
            </div>
          </div>
          <div
            role="listbox"
            aria-label={t('common.a11y.countryCode', 'Country calling code')}
            className="max-h-56 overflow-y-auto divide-y divide-border/40 p-1"
          >
            {filteredCountries.length === 0 ? (
              <div className="p-3 text-center text-xs text-muted-foreground">
                {t('common.a11y.noCountryFound', 'No country found.')}
              </div>
            ) : (
              filteredCountries.map((c) => {
                const isSelected = c.iso2 === selectedCountry.iso2
                return (
                  <button
                    key={c.iso2}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleCountrySelect(c)}
                    className={cn(
                      'w-full flex items-center justify-between p-2 rounded-[8px] text-start text-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                      isSelected && 'bg-accent text-primary-text font-medium'
                    )}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="text-sm leading-none" aria-hidden="true">{c.flag}</span>
                      <span className="truncate">{c.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] text-muted-foreground">
                      <span>{c.dialCode}</span>
                      {isSelected && <Check className="h-3 w-3 text-primary-text ms-1" aria-hidden="true" />}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* National Number Input */}
      <div className="relative flex-1">
        <Input
          id={id}
          type="tel"
          dir="ltr"
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-label={!id ? t('common.a11y.phoneNumber', 'Phone number') : undefined}
          value={nationalNumber}
          onChange={handleNumberChange}
          placeholder={placeholder}
          className="h-(--control-h) text-base sm:text-sm font-mono tracking-wider ps-2.5 pe-8"
        />
        <Phone className="absolute end-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground opacity-60 pointer-events-none" aria-hidden="true" />
      </div>
    </div>
  )
}

