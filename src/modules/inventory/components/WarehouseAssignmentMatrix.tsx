/**
 * Warehouse Assignment Matrix Component
 * Feature: 006-inventory-items-tracking
 */

import React, { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Label } from '@/components/ui/label'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import {
  useInventoryWarehouseSettingsQuery,
  useAssignWarehouseMutation,
  useUpdateWarehouseCapabilitiesMutation,
  useSetDefaultWarehouseMutation,
  useRemoveWarehouseAssignmentMutation,
} from '../queries/useInventoryWarehouses'
import { useInventoryOnboardingLookupsQuery } from '../queries/useInventoryItems'
import { Star, Plus, Trash2, Warehouse, AlertCircle, Loader2, AlertTriangle } from 'lucide-react'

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
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null)

  const assignedIds = new Set(assignments.map((a) => a.warehouseId))
  const availableWarehouses = useMemo(
    () => (lookups?.warehouses ?? []).filter((w) => !assignedIds.has(w.id)),
    [lookups?.warehouses, assignments],
  )

  const warehouseOptions: ComboboxOption[] = useMemo(
    () =>
      availableWarehouses.map((w) => ({
        value: w.id,
        label: w.name,
        subLabel: `${w.branchName}${w.isCentral ? ' • Central Hub' : ''}`,
        badge: w.warehouseCode,
        keywords: [w.warehouseCode, w.name, w.branchName],
      })),
    [availableWarehouses],
  )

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
      toast.success('Warehouse facility assigned.')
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
    currentValue: boolean,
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
      toast.success('Default warehouse updated.')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to set default warehouse')
    }
  }

  const handleConfirmRemove = async () => {
    if (!removeTarget) return
    try {
      await removeMutation.mutateAsync({ assignmentId: removeTarget.id })
      toast.success(`Removed warehouse assignment "${removeTarget.name}".`)
      setRemoveTarget(null)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove warehouse assignment')
    }
  }

  return (
    <div className="space-y-4">
      {errorMsg && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{errorMsg}</AlertDescription>
        </Alert>
      )}

      {!isReadOnly && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Warehouse className="h-4 w-4 text-primary" />
              Assign Authorized Warehouse Facility
            </CardTitle>
            <CardDescription>
              Enable operational receiving, issuing, transfers, and purchasing per facility.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleAssignWarehouse}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
                <div className="w-full sm:max-w-sm">
                  <Combobox
                    options={warehouseOptions}
                    value={selectedWarehouseId}
                    onChange={setSelectedWarehouseId}
                    placeholder="Select authorized warehouse facility..."
                    searchPlaceholder="Search warehouse code, name, or branch..."
                    emptyText="All active warehouses are already assigned."
                    triggerClassName="h-9 text-xs"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                  <Checkbox
                    checked={makeDefault}
                    onCheckedChange={(checked) => setMakeDefault(Boolean(checked))}
                  />
                  <span>Set as Default Warehouse</span>
                </label>
              </div>

              <Button
                type="submit"
                size="sm"
                disabled={!selectedWarehouseId || assignMutation.isPending}
                className="h-9 text-xs font-semibold w-full sm:w-auto"
              >
                {assignMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                )}
                {assignMutation.isPending ? 'Assigning...' : 'Assign Warehouse'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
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
                  <TableCell colSpan={9} className="text-center py-8 text-xs text-muted-foreground">
                    Loading warehouse assignments...
                  </TableCell>
                </TableRow>
              ) : assignments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-xs text-muted-foreground">
                    No warehouses assigned yet. Assign an authorized warehouse above to enable operational routing.
                  </TableCell>
                </TableRow>
              ) : (
                assignments.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground text-xs">
                          {row.warehouseName}
                        </span>
                        <span className="font-mono text-[10px] text-primary">
                          {row.warehouseCode} {row.isCentral ? '• CENTRAL' : ''}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{row.branchName}</TableCell>
                    <TableCell className="text-center">
                      <button
                        type="button"
                        disabled={isReadOnly || row.isDefault || !row.isActive}
                        onClick={() => handlePromoteDefault(row.warehouseId)}
                        className="inline-flex items-center justify-center p-1 rounded hover:bg-primary/10 disabled:opacity-90 cursor-pointer"
                        title={
                          row.isDefault
                            ? 'Active Default Warehouse'
                            : 'Click to promote as default warehouse'
                        }
                      >
                        <Star
                          className={
                            row.isDefault
                              ? 'h-4 w-4 text-amber-500 fill-amber-400'
                              : 'h-4 w-4 text-muted-foreground/50 hover:text-primary-text'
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
                          className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold border transition-colors cursor-pointer ${
                            enabled
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                              : 'bg-muted text-muted-foreground border-border'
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
                          onClick={() =>
                            setRemoveTarget({ id: row.id, name: row.warehouseName })
                          }
                          className="h-7 px-2 text-destructive hover:bg-destructive/10"
                          title="Remove warehouse assignment"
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
        </CardContent>
      </Card>

      <AlertDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && !removeMutation.isPending && setRemoveTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-4 h-4" />
              Remove Warehouse Assignment?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will remove{' '}
              <strong className="text-foreground">{removeTarget?.name}</strong> from this
              inventory item&apos;s authorized facilities.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmRemove()
              }}
              disabled={removeMutation.isPending}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              {removeMutation.isPending && (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              )}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
