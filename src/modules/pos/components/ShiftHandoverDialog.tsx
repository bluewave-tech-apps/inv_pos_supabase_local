import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRightLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { handoverEmployeeShiftServerFn } from '../api/pos-sessions.api'
import type { PosEmployeeShiftDto } from '../types/pos.types'

export interface ShiftHandoverDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  shift: PosEmployeeShiftDto
  eligibleOperators: Array<{ employeeId: string; employeeName: string; employeeCode?: string | null }>
  onHandedOver?: (result: { closedShift: PosEmployeeShiftDto; nextShift: PosEmployeeShiftDto }) => void
}

export function ShiftHandoverDialog({
  open,
  onOpenChange,
  shift,
  eligibleOperators,
  onHandedOver,
}: ShiftHandoverDialogProps) {
  const queryClient = useQueryClient()
  const candidates = eligibleOperators.filter((op) => op.employeeId !== shift.employeeId)
  const [targetEmployeeId, setTargetEmployeeId] = useState(candidates[0]?.employeeId ?? '')
  const [targetEmployeePin, setTargetEmployeePin] = useState('')
  const [notes, setNotes] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const effectiveTargetId = targetEmployeeId || candidates[0]?.employeeId || ''

  const handoverMutation = useMutation({
    mutationFn: () =>
      handoverEmployeeShiftServerFn({
        data: {
          shiftId: shift.id,
          targetEmployeeId: effectiveTargetId,
          targetEmployeePin,
          notes: notes.trim() || null,
        },
      }),
    onSuccess: async (res) => {
      setErrorMessage(null)
      setTargetEmployeePin('')
      setNotes('')
      await queryClient.invalidateQueries({ queryKey: ['pos-employee-shifts'] })
      await queryClient.invalidateQueries({ queryKey: ['pos-operating-sessions'] })
      onOpenChange(false)
      onHandedOver?.(res)
    },
    onError: (err) => setErrorMessage(err instanceof Error ? err.message : 'Shift handover failed.'),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4 text-amber-400" />
            Handover Cashier Shift #{shift.id}
          </DialogTitle>
          <DialogDescription>
            Transfer active terminal &amp; register responsibility cleanly while keeping the open
            cash drawer active.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {errorMessage && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {errorMessage}
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Incoming Terminal Operator</Label>
            <select
              value={effectiveTargetId}
              onChange={(e) => setTargetEmployeeId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              {candidates.length === 0 ? (
                <option value="">No other assigned operators</option>
              ) : (
                candidates.map((op) => (
                  <option key={op.employeeId} value={op.employeeId}>
                    {op.employeeName} {op.employeeCode ? `(${op.employeeCode})` : `#${op.employeeId}`}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label>Incoming Operator PIN</Label>
            <Input
              type="password"
              inputMode="numeric"
              maxLength={12}
              value={targetEmployeePin}
              onChange={(e) => setTargetEmployeePin(e.target.value.replace(/\D/g, '').slice(0, 12))}
              placeholder="Enter incoming operator PIN (4-12 digits)"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Handover Notes</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mid-day cashier relief..."
              rows={2}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={
              !effectiveTargetId || targetEmployeePin.length < 4 || handoverMutation.isPending
            }
            onClick={() => handoverMutation.mutate()}
          >
            {handoverMutation.isPending ? 'Transferring...' : 'Complete Handover'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

