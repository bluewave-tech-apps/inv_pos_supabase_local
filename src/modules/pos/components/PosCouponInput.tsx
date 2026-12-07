import React, { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import {
  Tag,
  X,
  CheckCircle2,
  Loader2,
  ChevronsUpDown,
  Sparkles,
  TicketPercent,
  CalendarClock,
  AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  searchPOSPromotionsAndCouponsServerFn,
  validatePOSCouponServerFn,
} from '../api/pos-checkout.api'
import type { PosPromoCouponSearchItem } from '../services/pos-promotion.service'

interface PosCouponInputProps {
  appliedCoupons: string[]
  appliedPromotionCodes?: string[]
  customerId?: string | null
  onAddCoupon: (code: string) => void
  onRemoveCoupon: (code: string) => void
  onAddPromotionCode?: (code: string) => void
  onRemovePromotionCode?: (code: string) => void
}

export function PosCouponInput({
  appliedCoupons,
  appliedPromotionCodes = [],
  customerId,
  onAddCoupon,
  onRemoveCoupon,
  onAddPromotionCode,
  onRemovePromotionCode,
}: PosCouponInputProps) {
  const { t, i18n } = useTranslation('pos')
  const locale = i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US'
  const [open, setOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [code, setCode] = useState('')
  const [modeFilter, setModeFilter] = useState<'ALL' | 'PROMOTION' | 'COUPON'>('ALL')
  const [isValidating, setIsValidating] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null)

  const { data: dbItems = [], isLoading: isSearching } = useQuery({
    queryKey: ['pos-promos-coupons-search', searchQuery, customerId],
    queryFn: () =>
      searchPOSPromotionsAndCouponsServerFn({
        data: {
          search: searchQuery.trim() || undefined,
          customerId: customerId ?? null,
          limit: 40,
        },
      }),
  })

  // Hide expired items strictly and filter by selected mode (All / Promo Code / Coupon)
  const visibleItems = useMemo(() => {
    const nowMs = Date.now()
    return dbItems.filter((it) => {
      if (new Date(it.validTo).getTime() < nowMs) return false
      if (modeFilter !== 'ALL' && it.kind !== modeFilter) return false
      return true
    })
  }, [dbItems, modeFilter])

  const rewardLookup = useMemo(() => {
    const map = new Map<string, PosPromoCouponSearchItem>()
    for (const it of dbItems) {
      map.set(it.code.toUpperCase(), it)
    }
    return map
  }, [dbItems])

  const handleSelectFromDropdown = async (item: PosPromoCouponSearchItem) => {
    const nowMs = Date.now()
    if (new Date(item.validTo).getTime() < nowMs) {
      setFeedback({ ok: false, msg: t('cartOps.coupon.expiredError', { code: item.code }) })
      return
    }
    if (item.availability === 'UPCOMING' || new Date(item.validFrom).getTime() > nowMs) {
      setFeedback({
        ok: false,
        msg: t('cartOps.coupon.startsOnError', {
          code: item.code,
          summary: item.rewardSummary,
          date: new Date(item.validFrom).toLocaleDateString(locale),
        }),
      })
      return
    }

    const normalized = item.code.trim().toUpperCase()
    if (item.kind === 'PROMOTION') {
      if (onAddPromotionCode) {
        onAddPromotionCode(normalized)
      } else {
        onAddCoupon(normalized)
      }
      setFeedback({
        ok: true,
        msg: t('cartOps.coupon.promoApplied', {
          code: normalized,
          summary: item.rewardSummary,
        }),
      })
      setOpen(false)
      return
    }

    // Validate coupon against live capacity & customer rules
    setIsValidating(true)
    setFeedback(null)
    try {
      const res = await validatePOSCouponServerFn({
        data: { code: normalized, customerId: customerId ?? null },
      })
      if (res.isValid) {
        onAddCoupon(normalized)
        setFeedback({
          ok: true,
          msg: t('cartOps.coupon.couponApplied', {
            code: normalized,
            summary: item.rewardSummary,
          }),
        })
        setOpen(false)
      } else {
        setFeedback({ ok: false, msg: res.reason || t('cartOps.coupon.couponInvalid') })
      }
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || t('cartOps.coupon.validateCouponError') })
    } finally {
      setIsValidating(false)
    }
  }

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = code.trim().toUpperCase()
    if (!trimmed) return

    setIsValidating(true)
    setFeedback(null)
    try {
      // Check if code matches a known Promotion in DB first
      const matchedDbItem = rewardLookup.get(trimmed)
      if (matchedDbItem && matchedDbItem.kind === 'PROMOTION') {
        await handleSelectFromDropdown(matchedDbItem)
        setCode('')
        return
      }

      const res = await validatePOSCouponServerFn({
        data: { code: trimmed, customerId: customerId ?? null },
      })
      if (res.isValid) {
        onAddCoupon(trimmed)
        setCode('')
        setFeedback({
          ok: true,
          msg: matchedDbItem?.rewardSummary
            ? t('cartOps.coupon.couponApplied', {
                code: trimmed,
                summary: matchedDbItem.rewardSummary,
              })
            : t('cartOps.coupon.couponAppliedSimple', { code: trimmed }),
        })
      } else {
        setFeedback({ ok: false, msg: res.reason || t('cartOps.coupon.codeInvalid') })
      }
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || t('cartOps.coupon.validateCodeError') })
    } finally {
      setIsValidating(false)
    }
  }

  return (
    <div className="space-y-2">
      {/* Mode selector & Searchable DB Dropdown Trigger */}
      <div className="flex items-center gap-1.5">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              role="combobox"
              aria-expanded={open}
              className="flex-1 justify-between h-8 text-xs font-normal px-2.5"
            >
              <span className="flex items-center gap-1.5 truncate">
                <TicketPercent className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="truncate">{t('cartOps.coupon.browseTrigger')}</span>
              </span>
              <ChevronsUpDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[340px] p-0" align="start">
            <div className="flex items-center gap-1 p-1.5 border-b bg-muted/30">
              {(['ALL', 'PROMOTION', 'COUPON'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModeFilter(m)}
                  className={`flex-1 rounded px-2 py-1 text-[10px] font-semibold transition-colors ${
                    modeFilter === m
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {m === 'ALL'
                    ? t('cartOps.coupon.filterAll')
                    : m === 'PROMOTION'
                      ? t('cartOps.coupon.filterPromo')
                      : t('cartOps.coupon.filterCoupon')}
                </button>
              ))}
            </div>
            <Command shouldFilter={false}>
              <CommandInput
                value={searchQuery}
                onValueChange={setSearchQuery}
                placeholder={t('cartOps.coupon.searchPlaceholder')}
                className="h-8 text-xs"
              />
              <CommandList className="max-h-[240px]">
                {isSearching ? (
                  <div className="py-6 text-center text-xs text-muted-foreground flex items-center justify-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {t('cartOps.coupon.searching')}
                  </div>
                ) : visibleItems.length === 0 ? (
                  <CommandEmpty className="py-6 text-center text-xs text-muted-foreground">
                    {t('cartOps.coupon.empty')}
                  </CommandEmpty>
                ) : (
                  <CommandGroup>
                    {visibleItems.map((item) => {
                      const isUpcoming = item.availability === 'UPCOMING'
                      const isAlreadyApplied =
                        appliedCoupons.includes(item.code.toUpperCase()) ||
                        appliedPromotionCodes.includes(item.code.toUpperCase())
                      return (
                        <CommandItem
                          key={item.id}
                          value={item.code}
                          disabled={isUpcoming}
                          onSelect={() => {
                            if (!isUpcoming) {
                              void handleSelectFromDropdown(item)
                            }
                          }}
                          className={`flex flex-col items-start gap-1 py-2 px-2.5 text-xs ${
                            isUpcoming ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Badge
                                variant={item.kind === 'PROMOTION' ? 'default' : 'secondary'}
                                className="text-[9px] px-1 py-0 h-4 shrink-0"
                              >
                                {item.kind === 'PROMOTION'
                                  ? t('cartOps.coupon.badgePromo')
                                  : t('cartOps.coupon.badgeCoupon')}
                              </Badge>
                              <span className="font-mono font-bold truncate">{item.code}</span>
                            </div>
                            <Badge
                              variant="outline"
                              className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 border-emerald-500/40 shrink-0"
                            >
                              {item.rewardSummary}
                            </Badge>
                          </div>

                          <div className="flex items-center justify-between w-full text-[11px] text-muted-foreground">
                            <span className="truncate">{item.name}</span>
                            {isUpcoming ? (
                              <span className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 shrink-0">
                                <CalendarClock className="w-3 h-3" />
                                {t('cartOps.coupon.startsDate', {
                                  date: new Date(item.validFrom).toLocaleDateString(locale),
                                })}
                              </span>
                            ) : isAlreadyApplied ? (
                              <span className="text-[10px] text-emerald-600 font-medium shrink-0">
                                {t('cartOps.coupon.applied')}
                              </span>
                            ) : (
                              <span className="text-[10px] shrink-0">
                                {t('cartOps.coupon.validTil', {
                                  date: new Date(item.validTo).toLocaleDateString(locale),
                                })}
                              </span>
                            )}
                          </div>
                        </CommandItem>
                      )
                    })}
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      {/* Direct Promo / Coupon Code Entry */}
      <form onSubmit={handleApply} className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Tag className="w-3.5 h-3.5 absolute start-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={t('cartOps.coupon.inputPlaceholder')}
            className="h-8 ps-7 text-xs font-mono uppercase"
          />
        </div>
        <Button type="submit" size="sm" variant="secondary" disabled={isValidating || !code.trim()}>
          {isValidating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t('cartOps.coupon.applyBtn')}
        </Button>
      </form>

      {feedback && (
        <div
          className={`text-[11px] flex items-center gap-1 ${
            feedback.ok ? 'text-emerald-600' : 'text-destructive'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-3 h-3 shrink-0" />
          ) : (
            <AlertCircle className="w-3 h-3 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Applied Promo Codes & Coupons Chips */}
      {(appliedPromotionCodes.length > 0 || appliedCoupons.length > 0) && (
        <div className="flex flex-wrap gap-1">
          {appliedPromotionCodes.map((p) => {
            const info = rewardLookup.get(p.toUpperCase())
            return (
              <Badge
                key={`promo-${p}`}
                variant="default"
                className="text-[10px] gap-1 pe-1 font-mono"
              >
                <Sparkles className="w-2.5 h-2.5" />
                {p}
                {info?.rewardSummary ? ` (${info.rewardSummary})` : ''}
                {onRemovePromotionCode && (
                  <button
                    type="button"
                    onClick={() => onRemovePromotionCode(p)}
                    className="hover:text-destructive ms-0.5"
                    aria-label={t('cartOps.coupon.removePromoAria', { code: p })}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </Badge>
            )
          })}
          {appliedCoupons.map((c) => {
            const info = rewardLookup.get(c.toUpperCase())
            return (
              <Badge
                key={`coupon-${c}`}
                variant="secondary"
                className="text-[10px] gap-1 pe-1 font-mono"
              >
                {c}
                {info?.rewardSummary ? ` (${info.rewardSummary})` : ''}
                <button
                  type="button"
                  onClick={() => onRemoveCoupon(c)}
                  className="hover:text-destructive ms-0.5"
                  aria-label={t('cartOps.coupon.removeCouponAria', { code: c })}
                >
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            )
          })}
        </div>
      )}
    </div>
  )
}
