import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation('pos')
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
    onError: (err) => setErrorMessage(err instanceof Error ? err.message : t('cartOps.shiftHandover.handoverFailed')),
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4 text-amber-400" />
            {t('cartOps.shiftHandover.title', { shiftId: shift.id })}
          </DialogTitle>
          <DialogDescription>
            {t('cartOps.shiftHandover.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {errorMessage && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {errorMessage}
            </div>
          )}

          <div className="space-y-1.5">
            <Label>{t('cartOps.shiftHandover.incomingOperatorLabel')}</Label>
            <select
              value={effectiveTargetId}
              onChange={(e) => setTargetEmployeeId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              {candidates.length === 0 ? (
                <option value="">{t('cartOps.shiftHandover.noOperators')}</option>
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
            <Label>{t('cartOps.shiftHandover.incomingPinLabel')}</Label>
            <Input
              type="password"
              inputMode="numeric"
              maxLength={12}
              value={targetEmployeePin}
              onChange={(e) => setTargetEmployeePin(e.target.value.replace(/\D/g, '').slice(0, 12))}
              placeholder={t('cartOps.shiftHandover.pinPlaceholder')}
            />
          </div>

          <div className="space-y-1.5">
            <Label>{t('cartOps.shiftHandover.notesLabel')}</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('cartOps.shiftHandover.notesPlaceholder')}
              rows={2}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('cartOps.shiftHandover.cancel')}
          </Button>
          <Button
            disabled={
              !effectiveTargetId || targetEmployeePin.length < 4 || handoverMutation.isPending
            }
            onClick={() => handoverMutation.mutate()}
          >
            {handoverMutation.isPending
              ? t('cartOps.shiftHandover.transferring')
              : t('cartOps.shiftHandover.completeButton')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

