/**
 * Inventory Item Tracking Policy & Shelf-Life Governance Settings
 * Feature: 006-inventory-items-tracking (US5 / T047)
 */

import React, { useState } from 'react'
import { QrCode, CalendarClock, Layers, CheckCircle2, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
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
    initialPolicy?.isBatchTracked ?? false
  )
  const [isSerialTracked, setIsSerialTracked] = useState<boolean>(
    initialPolicy?.isSerialTracked ?? false
  )
  const [isExpiryTracked, setIsExpiryTracked] = useState<boolean>(
    initialPolicy?.isExpiryTracked ?? false
  )
  const [isMfgDateTracked, setIsMfgDateTracked] = useState<boolean>(
    initialPolicy?.isMfgDateTracked ?? false
  )
  const [issueStrategy, setIssueStrategy] = useState<TrackingIssueStrategy>(
    initialPolicy?.issueStrategy ?? 'FIFO'
  )
  const [minShelfLifeDays, setMinShelfLifeDays] = useState<number>(
    initialPolicy?.minShelfLifeDays ?? 0
  )
  const [requireSupplierBatch, setRequireSupplierBatch] = useState<boolean>(
    initialPolicy?.requireSupplierBatch ?? false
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
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update tracking policy')
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <QrCode className="h-4 w-4 text-primary" />
          Traceability, Shelf-Life & Issue Strategy Governance
        </CardTitle>
        <CardDescription>
          Configure batch/lot tracking, unit-level serialization, and strategic stock issue rules (
          <code className="text-xs font-mono">FIFO / FEFO / LIFO / SPECIFIC_ID</code>).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          {errorMessage && (
            <div className="rounded-md bg-destructive/10 border border-destructive/30 px-3 py-2 text-sm text-destructive flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {savedSuccess && (
            <div className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-sm text-emerald-600 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Tracking policy updated and recorded in audit trail.</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center justify-between rounded-lg border p-3.5">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-blue-500" />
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

            <div className="flex items-center justify-between rounded-lg border p-3.5">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium flex items-center gap-1.5">
                  <QrCode className="h-4 w-4 text-purple-500" />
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

            <div className="flex items-center justify-between rounded-lg border p-3.5">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-amber-500" />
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

            <div className="flex items-center justify-between rounded-lg border p-3.5">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium">Require Supplier Batch Code</Label>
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            <div className="space-y-1.5">
              <Label>Stock Issue Strategy</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                value={issueStrategy}
                onChange={(e) => setIssueStrategy(e.target.value as TrackingIssueStrategy)}
                disabled={!canEdit}
              >
                <option value="FIFO">FIFO (First-In, First-Out)</option>
                <option value="FEFO">FEFO (First-Expired, First-Out)</option>
                <option value="LIFO">LIFO (Last-In, First-Out)</option>
                <option value="MANUAL">MANUAL (Explicit Lot/Serial Pick)</option>
              </select>
              {issueStrategy === 'FEFO' && (!isBatchTracked || !isExpiryTracked) && (
                <p className="text-xs text-amber-600">
                  Note: FEFO requires both Batch Tracking and Expiration Date Tracking enabled.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Minimum Remaining Shelf-Life (Days)</Label>
              <Input
                type="number"
                min="0"
                step="1"
                value={minShelfLifeDays}
                onChange={(e) => setMinShelfLifeDays(Number(e.target.value))}
                disabled={!canEdit}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3.5 py-2 self-end h-9">
              <Label className="text-xs">Track Manufacture Date</Label>
              <Switch
                checked={isMfgDateTracked}
                onCheckedChange={setIsMfgDateTracked}
                disabled={!canEdit}
              />
            </div>
          </div>

          {canEdit && (
            <div className="flex justify-end">
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? 'Saving Policy...' : 'Update Tracking Policy'}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}
