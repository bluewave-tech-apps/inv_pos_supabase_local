/**
 * Warehouse Assignment Matrix Component
 * Feature: 006-inventory-items-tracking
 */

import React, { useState } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import {
  useInventoryWarehouseSettingsQuery,
  useAssignWarehouseMutation,
  useUpdateWarehouseCapabilitiesMutation,
  useSetDefaultWarehouseMutation,
  useRemoveWarehouseAssignmentMutation,
} from '../queries/useInventoryWarehouses'
import { useInventoryOnboardingLookupsQuery } from '../queries/useInventoryItems'
import { Star, Plus, Trash2, Warehouse, AlertCircle } from 'lucide-react'

interface WarehouseAssignmentMatrixProps {
  inventoryItemId: string
  isReadOnly?: boolean
}

export function WarehouseAssignmentMatrix({
  inventoryItemId,
  isReadOnly = false,
}: WarehouseAssignmentMatrixProps) {
  const { data: assignments = [], isLoading } =
    useInventoryWarehouseSettingsQuery(inventoryItemId)
  const { data: lookups } = useInventoryOnboardingLookupsQuery()

  const assignMutation = useAssignWarehouseMutation(inventoryItemId)
  const updateCapabilitiesMutation = useUpdateWarehouseCapabilitiesMutation(inventoryItemId)
  const setDefaultMutation = useSetDefaultWarehouseMutation(inventoryItemId)
  const removeMutation = useRemoveWarehouseAssignmentMutation(inventoryItemId)

  const [selectedWarehouseId, setSelectedWarehouseId] = useState('')
  const [makeDefault, setMakeDefault] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const assignedIds = new Set(assignments.map((a) => a.warehouseId))
  const availableWarehouses = (lookups?.warehouses ?? []).filter((w) => !assignedIds.has(w.id))

  const handleAssignWarehouse = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedWarehouseId) return
    setErrorMsg(null)
    try {
      await assignMutation.mutateAsync({
        inventoryItemId,
        warehouseId: selectedWarehouseId,
        isDefault: makeDefault || assignments.length === 0,
        isReceivingAllowed: true,
        isIssuingAllowed: true,
        isTransferAllowed: true,
        isPurchasingAllowed: true,
      })
      setSelectedWarehouseId('')
      setMakeDefault(false)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to assign warehouse')
    }
  }

  const toggleCapability = async (
    assignmentId: string,
    field:
      | 'isReceivingAllowed'
      | 'isIssuingAllowed'
      | 'isTransferAllowed'
      | 'isPurchasingAllowed'
      | 'isActive',
    currentValue: boolean
  ) => {
    if (isReadOnly) return
    setErrorMsg(null)
    try {
      await updateCapabilitiesMutation.mutateAsync({
        assignmentId,
        [field]: !currentValue,
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update capability')
    }
  }

  const handlePromoteDefault = async (warehouseId: string) => {
    if (isReadOnly) return
    setErrorMsg(null)
    try {
      await setDefaultMutation.mutateAsync({
        inventoryItemId,
        warehouseId,
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to set default warehouse')
    }
  }

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!isReadOnly && (
        <form
          onSubmit={handleAssignWarehouse}
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#222d42] bg-[#111622] p-3"
        >
          <div className="flex flex-wrap items-center gap-3">
            <Warehouse className="h-4 w-4 text-amber-400" />
            <select
              value={selectedWarehouseId}
              onChange={(e) => setSelectedWarehouseId(e.target.value)}
              className="h-8 rounded border border-[#222d42] bg-[#0b0e14] px-3 text-xs text-white min-w-[260px]"
            >
              <option value="">Select authorized warehouse facility...</option>
              {availableWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  [{w.warehouseCode}] {w.name} — {w.branchName}
                  {w.isCentral ? ' (Central Hub)' : ''}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={makeDefault}
                onChange={(e) => setMakeDefault(e.target.checked)}
                className="rounded border-slate-600"
              />
              Set as Default Warehouse
            </label>
          </div>

          <Button
            type="submit"
            size="sm"
            disabled={!selectedWarehouseId || assignMutation.isPending}
            className="h-8 text-xs bg-amber-400 text-slate-950 hover:bg-amber-300 font-semibold"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            {assignMutation.isPending ? 'Assigning...' : 'Assign Warehouse'}
          </Button>
        </form>
      )}

      <div className="rounded-md border border-[#222d42] bg-[#0f1420] overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Warehouse Facility</TableHead>
              <TableHead>Operating Branch</TableHead>
              <TableHead className="text-center">Default</TableHead>
              <TableHead className="text-center">Receiving</TableHead>
              <TableHead className="text-center">Issuing</TableHead>
              <TableHead className="text-center">Transfers</TableHead>
              <TableHead className="text-center">Purchasing</TableHead>
              <TableHead className="text-center">Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-xs text-slate-400">
                  Loading warehouse assignments...
                </TableCell>
              </TableRow>
            ) : assignments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-xs text-slate-500">
                  No warehouses assigned yet. Assign an authorized warehouse above to enable operational routing.
                </TableCell>
              </TableRow>
            ) : (
              assignments.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-semibold text-white text-xs">
                        {row.warehouseName}
                      </span>
                      <span className="font-mono text-[10px] text-amber-400">
                        {row.warehouseCode} {row.isCentral ? '• CENTRAL' : ''}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-slate-300">{row.branchName}</TableCell>
                  <TableCell className="text-center">
                    <button
                      type="button"
                      disabled={isReadOnly || row.isDefault || !row.isActive}
                      onClick={() => handlePromoteDefault(row.warehouseId)}
                      className="inline-flex items-center justify-center p-1 rounded hover:bg-amber-400/10 disabled:opacity-90"
                      title={
                        row.isDefault
                          ? 'Active Default Warehouse'
                          : 'Click to promote as default warehouse'
                      }
                    >
                      <Star
                        className={
                          row.isDefault
                            ? 'h-4 w-4 text-amber-400 fill-amber-400'
                            : 'h-4 w-4 text-slate-600 hover:text-amber-300'
                        }
                      />
                    </button>
                  </TableCell>
                  {(
                    [
                      ['isReceivingAllowed', row.isReceivingAllowed],
                      ['isIssuingAllowed', row.isIssuingAllowed],
                      ['isTransferAllowed', row.isTransferAllowed],
                      ['isPurchasingAllowed', row.isPurchasingAllowed],
                    ] as const
                  ).map(([field, enabled]) => (
                    <TableCell key={field} className="text-center">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => toggleCapability(row.id, field, enabled)}
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold border transition-colors ${
                          enabled
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-slate-800/60 text-slate-500 border-slate-700'
                        }`}
                      >
                        {enabled ? 'ALLOWED' : 'BLOCKED'}
                      </button>
                    </TableCell>
                  ))}
                  <TableCell className="text-center">
                    <AirtableBadge variant={row.isActive ? 'emerald' : 'slate'} dot={true}>
                      {row.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </AirtableBadge>
                  </TableCell>
                  <TableCell className="text-right">
                    {!isReadOnly && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeMutation.mutate({ assignmentId: row.id })}
                        className="h-7 px-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

