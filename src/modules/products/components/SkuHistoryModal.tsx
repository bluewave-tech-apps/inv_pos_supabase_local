import React, { useState } from 'react'
import {
  History,
  Barcode,
  Clock,
  User,
  AlertCircle,
  Plus,
  CheckCircle2,
  Calendar,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSkuHistory, useChangeSku } from '../hooks/useSkuBarcodes'

interface SkuHistoryModalProps {
  productId: string
  variantId?: string | null
  currentSku: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SkuHistoryModal({
  productId,
  variantId,
  currentSku,
  open,
  onOpenChange,
}: SkuHistoryModalProps) {
  const { data: history = [], isLoading } = useSkuHistory(productId, variantId)
  const changeSkuMutation = useChangeSku()

  const [isChanging, setIsChanging] = useState(false)
  const [newSku, setNewSku] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleReset = () => {
    setIsChanging(false)
    setNewSku('')
    setReason('')
    setError(null)
  }

  const handleSubmitChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!newSku.trim() || !reason.trim()) {
      setError('Both new SKU and change reason are mandatory')
      return
    }

    try {
      await changeSkuMutation.mutateAsync({
        productId,
        variantId,
        newSku: newSku.trim().toUpperCase(),
        changeReason: reason.trim(),
      })
      handleReset()
    } catch (err: any) {
      setError(err?.message || 'Failed to update SKU')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between pr-4">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              <DialogTitle>SKU Audit History & Governance</DialogTitle>
            </div>
            {!isChanging && (
              <Button size="sm" onClick={() => setIsChanging(true)}>
                <Plus className="mr-1 h-3.5 w-3.5" />
                Change SKU
              </Button>
            )}
          </div>
          <DialogDescription>
            Company-wide SKU governance enforces zero reuse of retired SKUs and maintains immutable audit logs.
          </DialogDescription>
        </DialogHeader>

        {/* Change SKU Form */}
        {isChanging && (
          <form
            onSubmit={handleSubmitChange}
            className="rounded-lg border bg-muted/40 p-4 space-y-3"
          >
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wide">
              Reassign SKU (Generates Immutable Audit Event)
            </h4>

            {error && (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-2.5 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Current SKU</label>
                <Input value={currentSku} disabled className="font-mono bg-muted text-xs" />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">New SKU *</label>
                <Input
                  placeholder="e.g. SKU-PRD-NEW"
                  className="font-mono uppercase text-xs"
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value.toUpperCase())}
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">
                Mandatory Reason for Change (Audit Trail) *
              </label>
              <Input
                placeholder="e.g. Packaging redesign, barcode alignment, supplier update..."
                className="text-xs"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={handleReset}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={changeSkuMutation.isPending}>
                {changeSkuMutation.isPending ? 'Reassigning...' : 'Confirm Reassignment'}
              </Button>
            </div>
          </form>
        )}

        {/* Timeline of Records */}
        <div className="space-y-3 pt-2">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Historical SKU Ledger ({history.length} records)
          </h4>

          {isLoading ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              Loading SKU history...
            </div>
          ) : history.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
              No previous SKU changes on record. Current active SKU is{' '}
              <span className="font-mono font-semibold">{currentSku}</span>.
            </div>
          ) : (
            <div className="relative border-l border-border ml-4 space-y-4 py-2">
              {history.map((record) => (
                <div key={record.id} className="relative pl-6">
                  {/* Timeline dot */}
                  <div
                    className={`absolute -left-2 top-1.5 h-4 w-4 rounded-full border-2 bg-background flex items-center justify-center ${
                      record.isCurrent
                        ? 'border-emerald-500 text-emerald-500'
                        : 'border-muted-foreground/40 text-muted-foreground'
                    }`}
                  >
                    <div
                      className={`h-1.5 w-1.5 rounded-full ${
                        record.isCurrent ? 'bg-emerald-500' : 'bg-muted-foreground/40'
                      }`}
                    />
                  </div>

                  <div className="rounded-lg border bg-card p-3 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-foreground">
                          {record.sku}
                        </span>
                        {record.isCurrent ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">
                            <CheckCircle2 className="h-3 w-3" /> Current SKU
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            Retired
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(record.effectiveFrom).toLocaleDateString()}
                      </span>
                    </div>

                    {record.changeReason && (
                      <p className="mt-2 text-xs text-foreground/80 bg-muted/30 p-2 rounded">
                        "{record.changeReason}"
                      </p>
                    )}

                    <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>
                        Effective:{' '}
                        {new Date(record.effectiveFrom).toLocaleDateString()}
                        {record.effectiveTo
                          ? ` → ${new Date(record.effectiveTo).toLocaleDateString()}`
                          : ' → Present'}
                      </span>
                      {record.changedByEmployeeName && (
                        <span className="flex items-center gap-1">
                          <User className="h-3 w-3" />
                          {record.changedByEmployeeName}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

