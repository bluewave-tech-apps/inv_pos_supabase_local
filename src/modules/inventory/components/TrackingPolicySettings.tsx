/**
 * Inventory Item Tracking Policy & Shelf-Life Governance Settings
 * Feature: 006-inventory-items-tracking (US5 / T047)
 */

import React, { useState } from 'react'
import { toast } from 'sonner'
import {
  QrCode,
  CalendarClock,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Loader2,
} from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useUpdateTrackingPolicyMutation } from '../queries/useInventoryBatches'
import type { TrackingIssueStrategy } from '../schemas/inventory-tracking.schema'

interface TrackingPolicySettingsProps {
  inventoryItemId: string
  initialPolicy?: {
    isBatchTracked: boolean
    isSerialTracked: boolean
    isExpiryTracked: boolean
    isMfgDateTracked: boolean
    issueStrategy: TrackingIssueStrategy
    minShelfLifeDays: number
    requireSupplierBatch: boolean
  } | null
  canEdit?: boolean
}

export function TrackingPolicySettings({
  inventoryItemId,
  initialPolicy,
  canEdit = true,
}: TrackingPolicySettingsProps) {
  const mutation = useUpdateTrackingPolicyMutation(inventoryItemId)

  const [isBatchTracked, setIsBatchTracked] = useState<boolean>(
    initialPolicy?.isBatchTracked ?? false,
  )
  const [isSerialTracked, setIsSerialTracked] = useState<boolean>(
    initialPolicy?.isSerialTracked ?? false,
  )
  const [isExpiryTracked, setIsExpiryTracked] = useState<boolean>(
    initialPolicy?.isExpiryTracked ?? false,
  )
  const [isMfgDateTracked, setIsMfgDateTracked] = useState<boolean>(
    initialPolicy?.isMfgDateTracked ?? false,
  )
  const [issueStrategy, setIssueStrategy] = useState<TrackingIssueStrategy>(
    initialPolicy?.issueStrategy ?? 'FIFO',
  )
  const [minShelfLifeDays, setMinShelfLifeDays] = useState<number>(
    initialPolicy?.minShelfLifeDays ?? 0,
  )
  const [requireSupplierBatch, setRequireSupplierBatch] = useState<boolean>(
    initialPolicy?.requireSupplierBatch ?? false,
  )
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSavedSuccess(false)

    try {
      await mutation.mutateAsync({
        inventoryItemId,
        isBatchTracked,
        isSerialTracked,
        isExpiryTracked,
        isMfgDateTracked,
        issueStrategy,
        minShelfLifeDays: Number(minShelfLifeDays) || 0,
        requireSupplierBatch,
      })
      setSavedSuccess(true)
      toast.success('Tracking policy updated and recorded in audit trail.')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update tracking policy')
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <QrCode className="h-4 w-4 text-primary" />
          Traceability, Shelf-Life &amp; Issue Strategy Governance
        </CardTitle>
        <CardDescription>
          Configure batch/lot tracking, unit-level serialization, and strategic stock issue rules (
          <code className="text-xs font-mono">FIFO / FEFO / LIFO / MANUAL</code>).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          {errorMessage && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          {savedSuccess && (
            <Alert variant="success">
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>
                Tracking policy updated and recorded in audit trail.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/15 p-3.5">
              <div className="space-y-0.5">
                <Label className="text-xs sm:text-sm font-medium flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-blue-500 shrink-0" />
                  Batch / Lot Tracking
                </Label>
                <p className="text-xs text-muted-foreground">
                  Track receipts and issues by production or supplier lot number
                </p>
              </div>
              <Switch
                checked={isBatchTracked}
                onCheckedChange={(checked) => {
                  setIsBatchTracked(checked)
                  if (!checked && issueStrategy === 'FEFO') {
                    setIssueStrategy('FIFO')
                  }
                }}
                disabled={!canEdit}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/15 p-3.5">
              <div className="space-y-0.5">
                <Label className="text-xs sm:text-sm font-medium flex items-center gap-1.5">
                  <QrCode className="h-4 w-4 text-purple-500 shrink-0" />
                  Serial Number Tracking
                </Label>
                <p className="text-xs text-muted-foreground">
                  Enforce unique enterprise-wide serial identity per individual unit
                </p>
              </div>
              <Switch
                checked={isSerialTracked}
                onCheckedChange={setIsSerialTracked}
                disabled={!canEdit}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/15 p-3.5">
              <div className="space-y-0.5">
                <Label className="text-xs sm:text-sm font-medium flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-amber-500 shrink-0" />
                  Expiration Date Tracking
                </Label>
                <p className="text-xs text-muted-foreground">
                  Mandate expiry dates on lots and block expired lots from issuance
                </p>
              </div>
              <Switch
                checked={isExpiryTracked}
                onCheckedChange={(checked) => {
                  setIsExpiryTracked(checked)
                  if (!checked && issueStrategy === 'FEFO') {
                    setIssueStrategy('FIFO')
                  }
                }}
                disabled={!canEdit}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/15 p-3.5">
              <div className="space-y-0.5">
                <Label className="text-xs sm:text-sm font-medium">
                  Require Supplier Batch Code
                </Label>
                <p className="text-xs text-muted-foreground">
                  Mandate external vendor lot reference during batch registration
                </p>
              </div>
              <Switch
                checked={requireSupplierBatch}
                onCheckedChange={setRequireSupplierBatch}
                disabled={!canEdit || !isBatchTracked}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 items-start">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Stock Issue Strategy</Label>
              <Select
                value={issueStrategy}
                onValueChange={(val) => setIssueStrategy(val as TrackingIssueStrategy)}
                disabled={!canEdit}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select issue strategy" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FIFO">FIFO (First-In, First-Out)</SelectItem>
                  <SelectItem value="FEFO">FEFO (First-Expired, First-Out)</SelectItem>
                  <SelectItem value="LIFO">LIFO (Last-In, First-Out)</SelectItem>
                  <SelectItem value="MANUAL">MANUAL (Explicit Lot/Serial Pick)</SelectItem>
                </SelectContent>
              </Select>
              {issueStrategy === 'FEFO' && (!isBatchTracked || !isExpiryTracked) && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Note: FEFO requires both Batch Tracking and Expiration Date Tracking enabled.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Minimum Remaining Shelf-Life (Days)</Label>
              <Input
                type="number"
                min="0"
                step="1"
                value={minShelfLifeDays}
                onChange={(e) => setMinShelfLifeDays(Number(e.target.value))}
                disabled={!canEdit}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium invisible hidden md:block">
                Manufacture Date
              </Label>
              <div className="flex items-center justify-between rounded-md border border-border bg-muted/15 px-3.5 h-9">
                <Label className="text-xs font-medium">Track Manufacture Date</Label>
                <Switch
                  checked={isMfgDateTracked}
                  onCheckedChange={setIsMfgDateTracked}
                  disabled={!canEdit}
                />
              </div>
            </div>
          </div>

          {canEdit && (
            <div className="flex justify-end">
              <Button type="submit" disabled={mutation.isPending} className="w-full sm:w-auto">
                {mutation.isPending && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                {mutation.isPending ? 'Saving Policy...' : 'Update Tracking Policy'}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}
