/**
 * POS Price Override Dialog Component
 * Feature: 012-price-list-engine (US5: T051)
 *
 * Prompts cashier for new manual price, reason code, and supervisor approval
 */

import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NumberStepperInput } from '@/components/ui/number-stepper-input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'
import { usePOSCartStore, type POSCartItem } from '../stores/pos-cart.store'
import { ShieldAlert, Tag } from 'lucide-react'

interface PosPriceOverrideDialogProps {
  item: POSCartItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  currencySymbol?: string
}

const REASON_CODES = [
  { value: 'PRICE_MATCH', label: 'Competitor Price Match' },
  { value: 'DAMAGED_PACKAGING', label: 'Damaged Packaging / Minor Defect' },
  { value: 'VIP_COMPENSATION', label: 'VIP Courtesy / Customer Care' },
  { value: 'CLEARANCE_SPECIAL', label: 'Clearance / Unmarked Discount' },
  { value: 'SUPERVISOR_DISCRETION', label: 'Supervisor Discretion' },
  { value: 'OTHER', label: 'Other (Specify in notes)' },
]

export const PosPriceOverrideDialog: React.FC<PosPriceOverrideDialogProps> = ({
  item,
  open,
  onOpenChange,
  currencySymbol = '$',
}) => {
  const updateItemPriceOverride = usePOSCartStore((s) => s.updateItemPriceOverride)

  const [newPrice, setNewPrice] = useState('')
  const [reasonCode, setReasonCode] = useState('SUPERVISOR_DISCRETION')
  const [reasonNotes, setReasonNotes] = useState('')
  const [supervisorCode, setSupervisorCode] = useState('')
  const [error, setError] = useState<string | null>(null)

  React.useEffect(() => {
    if (item) {
      setNewPrice(item.unitPrice)
      setReasonCode('SUPERVISOR_DISCRETION')
      setReasonNotes('')
      setSupervisorCode('')
      setError(null)
    }
  }, [item])

  if (!item) return null

  const handleApply = () => {
    const priceNum = Number(newPrice)
    if (isNaN(priceNum) || priceNum < 0) {
      setError('Please enter a valid non-negative unit price.')
      return
    }

    if (!reasonCode) {
      setError('A reason code is required for manual price override.')
      return
    }

    const fullReason = reasonNotes.trim()
      ? `[${reasonCode}] ${reasonNotes.trim()}`
      : `[${reasonCode}]`

    updateItemPriceOverride(
      item.inventoryItemId,
      priceNum.toFixed(4),
      fullReason,
      supervisorCode.trim() || undefined
    )

    onOpenChange(false)
  }

  const selectedReasonLabel =
    REASON_CODES.find((rc) => rc.value === reasonCode)?.label ?? 'Select reason'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-primary" />
            <DialogTitle>Manual Price Override</DialogTitle>
          </div>
          <DialogDescription>
            Override system price for <span className="font-semibold">{item.name}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {error && (
            <div className="text-xs text-destructive bg-destructive/10 p-2 rounded flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 shrink-0" /> {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-muted-foreground">Original Unit Price</Label>
              <div className="text-sm font-semibold mt-1.5 font-mono tabular-nums">
                {currencySymbol}
                {Number(item.basePrice || item.unitPrice).toFixed(2)}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="override-price" className="text-xs text-foreground">
                New Unit Price ({currencySymbol.trim()})
              </Label>
              <NumberStepperInput
                id="override-price"
                min={0}
                step={0.5}
                precision={2}
                value={newPrice}
                onChange={setNewPrice}
                ariaLabel="New unit price"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-foreground">Reason Code</Label>
            <Select value={reasonCode} onValueChange={setReasonCode}>
              <SelectTrigger>
                <span className="truncate">{selectedReasonLabel}</span>
              </SelectTrigger>
              <SelectContent>
                {REASON_CODES.map((rc) => (
                  <SelectItem key={rc.value} value={rc.value}>
                    {rc.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="override-note" className="text-xs text-foreground">
              Notes / Justification
            </Label>
            <Input
              id="override-note"
              placeholder="e.g. Approved per store manager"
              value={reasonNotes}
              onChange={(e) => setReasonNotes(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="supervisor-id" className="text-xs text-foreground">
              Supervisor Employee ID / PIN (Optional)
            </Label>
            <Input
              id="supervisor-id"
              placeholder="ID or badge"
              value={supervisorCode}
              onChange={(e) => setSupervisorCode(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleApply}>Apply Override</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
