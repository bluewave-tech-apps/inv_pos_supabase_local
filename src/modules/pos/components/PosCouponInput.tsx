import React, { useState } from 'react'
import { Tag, X, CheckCircle2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { validatePOSCouponServerFn } from '../api/pos-checkout.api'

interface PosCouponInputProps {
  appliedCoupons: string[]
  customerId?: string | null
  onAddCoupon: (code: string) => void
  onRemoveCoupon: (code: string) => void
}

export function PosCouponInput({
  appliedCoupons,
  customerId,
  onAddCoupon,
  onRemoveCoupon,
}: PosCouponInputProps) {
  const [code, setCode] = useState('')
  const [isValidating, setIsValidating] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null)

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = code.trim().toUpperCase()
    if (!trimmed) return

    setIsValidating(true)
    setFeedback(null)
    try {
      const res = await validatePOSCouponServerFn({
        data: { code: trimmed, customerId: customerId ?? null },
      })
      if (res.isValid) {
        onAddCoupon(trimmed)
        setCode('')
        setFeedback({ ok: true, msg: `Coupon ${trimmed} applied` })
      } else {
        setFeedback({ ok: false, msg: res.reason || 'Coupon is not valid' })
      }
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || 'Unable to validate coupon' })
    } finally {
      setIsValidating(false)
    }
  }

  return (
    <div className="space-y-1.5">
      <form onSubmit={handleApply} className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Tag className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Enter promo coupon code..."
            className="h-8 pl-7 text-xs font-mono uppercase"
          />
        </div>
        <Button type="submit" size="sm" variant="secondary" disabled={isValidating || !code.trim()}>
          {isValidating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Apply'}
        </Button>
      </form>

      {feedback && (
        <div
          className={`text-[11px] flex items-center gap-1 ${
            feedback.ok ? 'text-emerald-600' : 'text-destructive'
          }`}
        >
          {feedback.ok && <CheckCircle2 className="w-3 h-3" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {appliedCoupons.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {appliedCoupons.map((c) => (
            <Badge key={c} variant="secondary" className="text-[10px] gap-1 pr-1 font-mono">
              {c}
              <button
                type="button"
                onClick={() => onRemoveCoupon(c)}
                className="hover:text-destructive"
                aria-label={`Remove coupon ${c}`}
              >
                <X className="w-3 h-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  )
}

