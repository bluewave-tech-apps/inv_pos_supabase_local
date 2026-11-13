import React, { useState } from 'react'
import { Percent, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { authorizePOSManualDiscountServerFn } from '../api/pos-checkout.api'

interface PosManualDiscountDialogProps {
  open: boolean
  onClose: () => void
  cartSubtotal: string
  appliedPromotionsCount: number
  onAuthorizeSuccess: (params: {
    discountAmount: string
    reason: string
    approvedByEmployeeId: string
  }) => void
}

export function PosManualDiscountDialog({
  open,
  onClose,
  cartSubtotal,
  appliedPromotionsCount,
  onAuthorizeSuccess,
}: PosManualDiscountDialogProps) {
  const [discountAmount, setDiscountAmount] = useState('0.00')
  const [reason, setReason] = useState('')
  const [supervisorId, setSupervisorId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isChecking, setIsChecking] = useState(false)

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setIsChecking(true)
    try {
      const auth = await authorizePOSManualDiscountServerFn({
        data: {
          cartSubtotal,
          manualDiscountAmount: discountAmount,
          appliedPromotionsCount,
          approvedByEmployeeId: supervisorId || null,
        },
      })

      if (!auth.allowed) {
        setError(auth.reason || 'Supervisor approval required')
        return
      }

      onAuthorizeSuccess({
        discountAmount,
        reason,
        approvedByEmployeeId: supervisorId,
      })
      onClose()
    } catch (err: any) {
      setError(err?.message || 'Manual discount authorization failed')
    } finally {
      setIsChecking(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-lg border bg-background p-5 space-y-4 shadow-xl">
        <div className="flex items-center gap-2 font-semibold text-base">
          <Percent className="w-4 h-4 text-primary" />
          <span>Manual Discount Authorization</span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div>
            <label className="text-xs font-medium block mb-1">Discount Amount ($)</label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={discountAmount}
              onChange={(e) => setDiscountAmount(e.target.value)}
            />
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">Reason / Note</label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Price match or customer goodwill"
              required
            />
          </div>

          <div>
            <label className="text-xs font-medium flex items-center gap-1 mb-1">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              Supervisor Employee ID (required above policy threshold)
            </label>
            <Input
              value={supervisorId}
              onChange={(e) => setSupervisorId(e.target.value)}
              placeholder="e.g. 2"
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isChecking}>
              {isChecking ? 'Checking...' : 'Apply Manual Discount'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

