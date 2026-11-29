import React, { useState } from 'react'
import { Percent, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NumberStepperInput } from '@/components/ui/number-stepper-input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { authorizePOSManualDiscountServerFn } from '../api/pos-checkout.api'

interface PosManualDiscountDialogProps {
  open: boolean
  onClose: () => void
  cartSubtotal: string
  appliedPromotionsCount: number
  currencySymbol?: string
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
  currencySymbol = '$',
  onAuthorizeSuccess,
}: PosManualDiscountDialogProps) {
  const [discountAmount, setDiscountAmount] = useState('0.00')
  const [reason, setReason] = useState('')
  const [supervisorId, setSupervisorId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isChecking, setIsChecking] = useState(false)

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
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Percent className="w-4 h-4 text-primary" />
            Manual Discount Authorization
          </DialogTitle>
          <DialogDescription>
            Apply an order-level manual discount subject to POS policy thresholds.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          <div className="space-y-1.5">
            <Label htmlFor="manual-disc-amount" className="text-xs font-medium text-foreground">
              Discount Amount ({currencySymbol.trim()})
            </Label>
            <NumberStepperInput
              id="manual-disc-amount"
              min={0}
              max={Number(cartSubtotal || 0) > 0 ? Number(cartSubtotal) : undefined}
              step={1}
              precision={2}
              value={discountAmount}
              onChange={setDiscountAmount}
              ariaLabel="Manual discount amount"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-disc-reason" className="text-xs font-medium text-foreground">
              Reason / Note
            </Label>
            <Input
              id="manual-disc-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Price match or customer goodwill"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="manual-disc-supervisor"
              className="text-xs font-medium text-foreground flex items-center gap-1"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              Supervisor Employee ID (required above policy threshold)
            </Label>
            <Input
              id="manual-disc-supervisor"
              value={supervisorId}
              onChange={(e) => setSupervisorId(e.target.value)}
              placeholder="e.g. 2"
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isChecking}>
              {isChecking ? 'Checking...' : 'Apply Manual Discount'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
