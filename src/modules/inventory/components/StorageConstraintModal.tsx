/**
 * Storage & Environmental Constraints Manager & 3-Tier Hierarchy Viewer
 * Feature: 006-inventory-items-tracking (US4 / T040)
 */

import React, { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  Thermometer,
  Droplets,
  Layers,
  Scale,
  Plus,
  Trash2,
  ShieldAlert,
  Building2,
  MapPin,
  Globe,
  AlertCircle,
  AlertTriangle,
  Loader2,
} from 'lucide-react'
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
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  useStorageConstraintsQuery,
  useResolvedStorageConstraintsQuery,
  useWarehouseLocationsForStorageQuery,
  useUpsertStorageConstraintMutation,
  useDeleteStorageConstraintMutation,
} from '../queries/useInventoryStorage'
import { useWarehouseSettingsQuery } from '../queries/useInventoryWarehouses'
import type { InventoryItemWarehouseAssignmentDto } from '../types/inventory-warehouse.types'

interface StorageConstraintModalProps {
  inventoryItemId: string
  canManageDefaults?: boolean
  canManageStorage?: boolean
}

export function StorageConstraintModal({
  inventoryItemId,
  canManageDefaults = true,
  canManageStorage = true,
}: StorageConstraintModalProps) {
  const { data: constraints = [], isLoading } = useStorageConstraintsQuery(inventoryItemId)
  const { data: warehouseSettings = [] } = useWarehouseSettingsQuery(inventoryItemId)
  const upsertMutation = useUpsertStorageConstraintMutation(inventoryItemId)
  const deleteMutation = useDeleteStorageConstraintMutation(inventoryItemId)

  // Form state
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('')
  const [selectedLocationId, setSelectedLocationId] = useState<string>('')
  const [minTemp, setMinTemp] = useState<string>('')
  const [maxTemp, setMaxTemp] = useState<string>('')
  const [minHumidity, setMinHumidity] = useState<string>('')
  const [maxHumidity, setMaxHumidity] = useState<string>('')
  const [maxWeight, setMaxWeight] = useState<string>('')
  const [maxStackHeight, setMaxStackHeight] = useState<string>('')
  const [minStorageQty, setMinStorageQty] = useState<string>('')
  const [maxStorageQty, setMaxStorageQty] = useState<string>('')
  const [specialHandlingNotes, setSpecialHandlingNotes] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [deleteConstraintId, setDeleteConstraintId] = useState<string | null>(null)

  // Simulator state
  const [simWarehouseId, setSimWarehouseId] = useState<string>('')
  const [simLocationId, setSimLocationId] = useState<string>('')

  const { data: formLocations = [] } = useWarehouseLocationsForStorageQuery(
    selectedWarehouseId || null,
  )
  const { data: simLocations = [] } = useWarehouseLocationsForStorageQuery(
    simWarehouseId || null,
  )

  const { data: resolvedConstraints } = useResolvedStorageConstraintsQuery(
    inventoryItemId,
    simWarehouseId,
    simLocationId || null,
  )

  const warehouseOptions: ComboboxOption[] = useMemo(
    () =>
      warehouseSettings.map((ws: InventoryItemWarehouseAssignmentDto) => ({
        value: ws.warehouseId,
        label: ws.warehouseName,
        subLabel: ws.branchName,
        badge: ws.warehouseCode,
        keywords: [ws.warehouseCode, ws.warehouseName],
      })),
    [warehouseSettings],
  )

  const formLocationOptions: ComboboxOption[] = useMemo(
    () =>
      formLocations.map((loc) => ({
        value: loc.id,
        label: loc.name,
        badge: loc.locationCode,
        keywords: [loc.locationCode, loc.name],
      })),
    [formLocations],
  )

  const simLocationOptions: ComboboxOption[] = useMemo(
    () =>
      simLocations.map((loc) => ({
        value: loc.id,
        label: loc.name,
        badge: loc.locationCode,
        keywords: [loc.locationCode, loc.name],
      })),
    [simLocations],
  )

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    try {
      await upsertMutation.mutateAsync({
        inventoryItemId,
        warehouseId: selectedWarehouseId || null,
        locationId: selectedLocationId || null,
        minTemperature: minTemp !== '' ? Number(minTemp) : null,
        maxTemperature: maxTemp !== '' ? Number(maxTemp) : null,
        minHumidity: minHumidity !== '' ? Number(minHumidity) : null,
        maxHumidity: maxHumidity !== '' ? Number(maxHumidity) : null,
        maxWeight: maxWeight !== '' ? Number(maxWeight) : null,
        maxStackHeight: maxStackHeight !== '' ? Number(maxStackHeight) : null,
        minStorageQty: minStorageQty !== '' ? Number(minStorageQty) : null,
        maxStorageQty: maxStorageQty !== '' ? Number(maxStorageQty) : null,
        specialHandlingNotes: specialHandlingNotes.trim() || null,
      })
      toast.success('Storage constraint saved.')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save storage constraint')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteConstraintId) return
    try {
      await deleteMutation.mutateAsync({
        constraintId: deleteConstraintId,
        changeReason: 'Removed via UI',
      })
      toast.success('Storage constraint removed.')
      setDeleteConstraintId(null)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to remove storage constraint')
    }
  }

  const getScopeBadge = (scope: string | null) => {
    if (!scope) return <Badge variant="outline">None</Badge>
    switch (scope) {
      case 'LOCATION_OVERRIDE':
        return <Badge className="bg-purple-600 text-white">Location Override</Badge>
      case 'WAREHOUSE_OVERRIDE':
        return <Badge className="bg-blue-600 text-white">Warehouse Override</Badge>
      case 'ITEM_DEFAULT':
        return <Badge variant="secondary">Item Default</Badge>
      default:
        return <Badge variant="outline">{scope}</Badge>
    }
  }

  return (
    <div className="space-y-6">
      {/* 3-Tier Effective Resolution Simulator */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            3-Tier Storage Hierarchy Resolution Simulator
          </CardTitle>
          <CardDescription>
            Preview effective environmental &amp; physical limits using{' '}
            <code className="text-xs font-mono">
              LOCATION_OVERRIDE &gt; WAREHOUSE_OVERRIDE &gt; ITEM_DEFAULT
            </code>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Target Warehouse</Label>
              <Combobox
                options={warehouseOptions}
                value={simWarehouseId}
                onChange={(val) => {
                  setSimWarehouseId(val)
                  setSimLocationId('')
                }}
                allowClear
                placeholder="Select warehouse to test..."
                searchPlaceholder="Search warehouse..."
                triggerClassName="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Target Storage Location (Optional)</Label>
              <Combobox
                options={simLocationOptions}
                value={simLocationId}
                onChange={setSimLocationId}
                disabled={!simWarehouseId}
                allowClear
                clearLabel="Warehouse-level only (no bin)"
                placeholder={
                  simWarehouseId ? 'Warehouse-level only (no bin)' : 'Select warehouse first...'
                }
                searchPlaceholder="Search bin code or name..."
                triggerClassName="h-9 text-xs"
              />
            </div>
          </div>

          {simWarehouseId && resolvedConstraints && (
            <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium">Effective Highest Scope:</span>
                {getScopeBadge(resolvedConstraints.effectiveScope)}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                <div className="rounded border border-border bg-background p-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1 gap-1">
                    <span className="flex items-center gap-1">
                      <Thermometer className="h-3.5 w-3.5" /> Temp (°C)
                    </span>
                    {getScopeBadge(resolvedConstraints.appliedRulesOrigins.temperatureOrigin)}
                  </div>
                  <div className="font-semibold font-mono text-xs">
                    {resolvedConstraints.minTemperature ?? '—'}°C to{' '}
                    {resolvedConstraints.maxTemperature ?? '—'}°C
                  </div>
                </div>

                <div className="rounded border border-border bg-background p-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1 gap-1">
                    <span className="flex items-center gap-1">
                      <Droplets className="h-3.5 w-3.5" /> Humidity (%)
                    </span>
                    {getScopeBadge(resolvedConstraints.appliedRulesOrigins.humidityOrigin)}
                  </div>
                  <div className="font-semibold font-mono text-xs">
                    {resolvedConstraints.minHumidity ?? '—'}% to{' '}
                    {resolvedConstraints.maxHumidity ?? '—'}%
                  </div>
                </div>

                <div className="rounded border border-border bg-background p-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1 gap-1">
                    <span className="flex items-center gap-1">
                      <Scale className="h-3.5 w-3.5" /> Max Weight
                    </span>
                    {getScopeBadge(resolvedConstraints.appliedRulesOrigins.weightOrigin)}
                  </div>
                  <div className="font-semibold font-mono text-xs">
                    {resolvedConstraints.maxWeight !== null
                      ? `${resolvedConstraints.maxWeight} kg`
                      : 'Unrestricted'}
                  </div>
                </div>

                <div className="rounded border border-border bg-background p-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1 gap-1">
                    <span className="flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5" /> Max Stack
                    </span>
                    {getScopeBadge(resolvedConstraints.appliedRulesOrigins.stackOrigin)}
                  </div>
                  <div className="font-semibold font-mono text-xs">
                    {resolvedConstraints.maxStackHeight !== null
                      ? `${resolvedConstraints.maxStackHeight} tiers`
                      : 'Unrestricted'}
                  </div>
                </div>
              </div>
              {resolvedConstraints.specialHandlingNotes && (
                <div className="text-xs text-muted-foreground flex items-center gap-1.5 pt-1">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span>
                    <strong>Handling Notes:</strong> {resolvedConstraints.specialHandlingNotes}
                  </span>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Upsert Storage Constraint Form */}
      {(canManageDefaults || canManageStorage) && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="h-4 w-4 text-primary" />
              Configure Storage &amp; Environmental Constraint
            </CardTitle>
            <CardDescription>
              Leave Warehouse and Location empty to define the Item Default, or select a Warehouse /
              Bin for scoped overrides.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              {errorMessage && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Scope Warehouse (Optional)</Label>
                  <Combobox
                    options={warehouseOptions}
                    value={selectedWarehouseId}
                    onChange={(val) => {
                      setSelectedWarehouseId(val)
                      setSelectedLocationId('')
                    }}
                    allowClear
                    clearLabel="Item-Wide Default (All Warehouses)"
                    placeholder="Item-Wide Default (All Warehouses)"
                    searchPlaceholder="Search warehouse..."
                    triggerClassName="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    Scope Storage Bin / Location (Optional)
                  </Label>
                  <Combobox
                    options={formLocationOptions}
                    value={selectedLocationId}
                    onChange={setSelectedLocationId}
                    disabled={!selectedWarehouseId}
                    allowClear
                    clearLabel="Entire Warehouse (No specific bin)"
                    placeholder={
                      selectedWarehouseId
                        ? 'Entire Warehouse (No specific bin)'
                        : 'Select scope warehouse first...'
                    }
                    searchPlaceholder="Search bin code or name..."
                    triggerClassName="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Min Temp (°C)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 2"
                    value={minTemp}
                    onChange={(e) => setMinTemp(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Max Temp (°C)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 8"
                    value={maxTemp}
                    onChange={(e) => setMaxTemp(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Min Humidity (%)</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    placeholder="e.g. 30"
                    value={minHumidity}
                    onChange={(e) => setMinHumidity(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Max Humidity (%)</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    placeholder="e.g. 65"
                    value={maxHumidity}
                    onChange={(e) => setMaxHumidity(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Max Weight (kg)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.1"
                    placeholder="e.g. 500"
                    value={maxWeight}
                    onChange={(e) => setMaxWeight(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Max Stack Height</Label>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="e.g. 4"
                    value={maxStackHeight}
                    onChange={(e) => setMaxStackHeight(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Min Bin Qty</Label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 10"
                    value={minStorageQty}
                    onChange={(e) => setMinStorageQty(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Max Bin Qty</Label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 200"
                    value={maxStorageQty}
                    onChange={(e) => setMaxStorageQty(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Special Handling &amp; Hazmat Instructions</Label>
                <Input
                  placeholder="e.g. Store away from direct heat sources; fragile glass vials"
                  value={specialHandlingNotes}
                  onChange={(e) => setSpecialHandlingNotes(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={upsertMutation.isPending} className="w-full sm:w-auto">
                  {upsertMutation.isPending && (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  )}
                  {upsertMutation.isPending ? 'Saving...' : 'Save Storage Constraint'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Active Storage Constraint Rules Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Configured Storage Constraint Tiers</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="text-xs text-muted-foreground p-6">Loading constraints...</div>
          ) : constraints.length === 0 ? (
            <div className="text-xs text-muted-foreground p-8 text-center">
              No storage constraints configured for this inventory item.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Scope Tier</TableHead>
                  <TableHead>Target Scope</TableHead>
                  <TableHead>Temp (°C)</TableHead>
                  <TableHead>Humidity (%)</TableHead>
                  <TableHead>Max Weight / Stack</TableHead>
                  <TableHead>Handling Notes</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {constraints.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{getScopeBadge(c.scope)}</TableCell>
                    <TableCell className="text-xs">
                      {c.scope === 'ITEM_DEFAULT' ? (
                        <span className="flex items-center gap-1 text-muted-foreground">
                          <Globe className="h-3.5 w-3.5" /> Enterprise Default
                        </span>
                      ) : c.scope === 'WAREHOUSE_OVERRIDE' ? (
                        <span className="flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5 text-blue-500" />
                          {c.warehouseCode} — {c.warehouseName}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-purple-500" />
                          {c.warehouseCode} / {c.locationCode}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {c.minTemperature ?? '—'}°C .. {c.maxTemperature ?? '—'}°C
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {c.minHumidity ?? '—'}% .. {c.maxHumidity ?? '—'}%
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {c.maxWeight ?? '—'} kg / {c.maxStackHeight ?? '—'} tiers
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                      {c.specialHandlingNotes ?? '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteConstraintId(c.id)}
                        disabled={deleteMutation.isPending}
                        className="h-7 px-2 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={Boolean(deleteConstraintId)}
        onOpenChange={(open) => !open && !deleteMutation.isPending && setDeleteConstraintId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-4 h-4" />
              Delete Storage Constraint?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Removing this constraint tier causes affected locations or warehouses to inherit the
              next parent rule in the hierarchy.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmDelete()
              }}
              disabled={deleteMutation.isPending}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              {deleteMutation.isPending && (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              )}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
