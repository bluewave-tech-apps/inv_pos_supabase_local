import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { PosTerminalDto, PosTerminalStatus } from '../../types/pos.types'

const ALLOWED_TARGETS: Record<PosTerminalStatus, PosTerminalStatus[]> = {
  DRAFT: ['ACTIVE', 'INACTIVE', 'DECOMMISSIONED'],
  ACTIVE: ['INACTIVE', 'MAINTENANCE', 'SUSPENDED', 'DECOMMISSIONED'],
  INACTIVE: ['ACTIVE', 'MAINTENANCE', 'SUSPENDED', 'DECOMMISSIONED'],
  MAINTENANCE: ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'DECOMMISSIONED'],
  SUSPENDED: ['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'DECOMMISSIONED'],
  DECOMMISSIONED: [],
}

export function PosTerminalStatusDialog({
  terminal,
  open,
  onOpenChange,
  isSubmitting,
  onConfirm,
}: {
  terminal: PosTerminalDto | null
  open: boolean
  onOpenChange: (open: boolean) => void
  isSubmitting?: boolean
  onConfirm: (terminalId: string, targetStatus: PosTerminalStatus, reason: string) => Promise<void>
}) {
  const options = terminal ? ALLOWED_TARGETS[terminal.status] : []
  const [targetStatus, setTargetStatus] = useState<PosTerminalStatus>(options[0] ?? 'ACTIVE')
  const [reason, setReason] = useState('')

  React.useEffect(() => {
    if (terminal && ALLOWED_TARGETS[terminal.status].length > 0) {
      setTargetStatus(ALLOWED_TARGETS[terminal.status][0])
      setReason('')
    }
  }, [terminal])

  if (!terminal) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Change Terminal Status &mdash; {terminal.terminalCode}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <p className="text-sm text-muted-foreground">
            Current status: <span className="font-semibold text-foreground">{terminal.status}</span>
          </p>
          <div className="space-y-2">
            <Label htmlFor="targetStatus">Target Lifecycle Status</Label>
            <select
              id="targetStatus"
              value={targetStatus}
              onChange={(e) => setTargetStatus(e.target.value as PosTerminalStatus)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
            >
              {options.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="statusReason">Audit Reason</Label>
            <Textarea
              id="statusReason"
              rows={3}
              placeholder="Reason for terminal lifecycle change..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            disabled={isSubmitting || options.length === 0}
            onClick={() => void onConfirm(terminal.id, targetStatus, reason)}
          >
            Confirm Transition
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

