/**
 * Storage & Environmental Constraints Manager & 3-Tier Hierarchy Viewer
 * Feature: 006-inventory-items-tracking (US4 / T040)
 */

import React, { useState } from 'react'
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
} from 'lucide-react'
import { Button } from '@/components/ui/button'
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

  // Simulator state
  const [simWarehouseId, setSimWarehouseId] = useState<string>('')
  const [simLocationId, setSimLocationId] = useState<string>('')

  const { data: formLocations = [] } = useWarehouseLocationsForStorageQuery(
    selectedWarehouseId || null
  )
  const { data: simLocations = [] } = useWarehouseLocationsForStorageQuery(
    simWarehouseId || null
  )

  const { data: resolvedConstraints } = useResolvedStorageConstraintsQuery(
    inventoryItemId,
    simWarehouseId,
    simLocationId || null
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
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save storage constraint')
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
            Preview effective environmental & physical limits using{' '}
            <code className="text-xs font-mono">
              LOCATION_OVERRIDE &gt; WAREHOUSE_OVERRIDE &gt; ITEM_DEFAULT
            </code>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Target Warehouse</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                value={simWarehouseId}
                onChange={(e) => {
                  setSimWarehouseId(e.target.value)
                  setSimLocationId('')
                }}
              >
                <option value="">Select warehouse to test...</option>
                {warehouseSettings.map((ws: InventoryItemWarehouseAssignmentDto) => (
                  <option key={ws.warehouseId} value={ws.warehouseId}>
                    {ws.warehouseCode} — {ws.warehouseName}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Target Storage Location (Optional)</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                value={simLocationId}
                onChange={(e) => setSimLocationId(e.target.value)}
                disabled={!simWarehouseId}
              >
                <option value="">Warehouse-level only (no bin)</option>
                {simLocations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.locationCode} — {loc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {simWarehouseId && resolvedConstraints && (
            <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Effective Highest Scope:</span>
                {getScopeBadge(resolvedConstraints.effectiveScope)}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                <div className="rounded border bg-background p-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                    <span className="flex items-center gap-1">
                      <Thermometer className="h-3.5 w-3.5" /> Temp (°C)
                    </span>
                    {getScopeBadge(resolvedConstraints.appliedRulesOrigins.temperatureOrigin)}
                  </div>
                  <div className="font-semibold">
                    {resolvedConstraints.minTemperature ?? '—'}°C to{' '}
                    {resolvedConstraints.maxTemperature ?? '—'}°C
                  </div>
                </div>

                <div className="rounded border bg-background p-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                    <span className="flex items-center gap-1">
                      <Droplets className="h-3.5 w-3.5" /> Humidity (%)
                    </span>
                    {getScopeBadge(resolvedConstraints.appliedRulesOrigins.humidityOrigin)}
                  </div>
                  <div className="font-semibold">
                    {resolvedConstraints.minHumidity ?? '—'}% to{' '}
                    {resolvedConstraints.maxHumidity ?? '—'}%
                  </div>
                </div>

                <div className="rounded border bg-background p-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                    <span className="flex items-center gap-1">
                      <Scale className="h-3.5 w-3.5" /> Max Weight
                    </span>
                    {getScopeBadge(resolvedConstraints.appliedRulesOrigins.weightOrigin)}
                  </div>
                  <div className="font-semibold">
                    {resolvedConstraints.maxWeight !== null
                      ? `${resolvedConstraints.maxWeight} kg`
                      : 'Unrestricted'}
                  </div>
                </div>

                <div className="rounded border bg-background p-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                    <span className="flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5" /> Max Stack
                    </span>
                    {getScopeBadge(resolvedConstraints.appliedRulesOrigins.stackOrigin)}
                  </div>
                  <div className="font-semibold">
                    {resolvedConstraints.maxStackHeight !== null
                      ? `${resolvedConstraints.maxStackHeight} tiers`
                      : 'Unrestricted'}
                  </div>
                </div>
              </div>
              {resolvedConstraints.specialHandlingNotes && (
                <div className="text-xs text-muted-foreground flex items-center gap-1.5 pt-1">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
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
              <Plus className="h-4 w-4" />
              Configure Storage & Environmental Constraint
            </CardTitle>
            <CardDescription>
              Leave Warehouse and Location empty to define the Item Default, or select a Warehouse /
              Bin for scoped overrides.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              {errorMessage && (
                <div className="rounded-md bg-destructive/10 border border-destructive/30 px-3 py-2 text-sm text-destructive">
                  {errorMessage}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Scope Warehouse (Optional)</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                    value={selectedWarehouseId}
                    onChange={(e) => {
                      setSelectedWarehouseId(e.target.value)
                      setSelectedLocationId('')
                    }}
                  >
                    <option value="">Item-Wide Default (All Warehouses)</option>
                    {warehouseSettings.map((ws: InventoryItemWarehouseAssignmentDto) => (
                      <option key={ws.warehouseId} value={ws.warehouseId}>
                        {ws.warehouseCode} — {ws.warehouseName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>Scope Storage Bin / Location (Optional)</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                    value={selectedLocationId}
                    onChange={(e) => setSelectedLocationId(e.target.value)}
                    disabled={!selectedWarehouseId}
                  >
                    <option value="">Entire Warehouse (No specific bin)</option>
                    {formLocations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.locationCode} — {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label>Min Temp (°C)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 2"
                    value={minTemp}
                    onChange={(e) => setMinTemp(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Max Temp (°C)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 8"
                    value={maxTemp}
                    onChange={(e) => setMaxTemp(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Min Humidity (%)</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    placeholder="e.g. 30"
                    value={minHumidity}
                    onChange={(e) => setMinHumidity(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Max Humidity (%)</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    placeholder="e.g. 65"
                    value={maxHumidity}
                    onChange={(e) => setMaxHumidity(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label>Max Weight (kg)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.1"
                    placeholder="e.g. 500"
                    value={maxWeight}
                    onChange={(e) => setMaxWeight(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Max Stack Height</Label>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="e.g. 4"
                    value={maxStackHeight}
                    onChange={(e) => setMaxStackHeight(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Min Bin Qty</Label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 10"
                    value={minStorageQty}
                    onChange={(e) => setMinStorageQty(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Max Bin Qty</Label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 200"
                    value={maxStorageQty}
                    onChange={(e) => setMaxStorageQty(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Special Handling & Hazmat Instructions</Label>
                <Input
                  placeholder="e.g. Store away from direct heat sources; fragile glass vials"
                  value={specialHandlingNotes}
                  onChange={(e) => setSpecialHandlingNotes(e.target.value)}
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={upsertMutation.isPending}>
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
        <CardContent>
          {isLoading ? (
            <div className="text-sm text-muted-foreground py-4">Loading constraints...</div>
          ) : constraints.length === 0 ? (
            <div className="text-sm text-muted-foreground py-6 text-center border rounded-md">
              No storage constraints configured for this inventory item.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4">Scope Tier</th>
                    <th className="py-2 pr-4">Target Target</th>
                    <th className="py-2 pr-4">Temp (°C)</th>
                    <th className="py-2 pr-4">Humidity (%)</th>
                    <th className="py-2 pr-4">Max Weight / Stack</th>
                    <th className="py-2 pr-4">Handling Notes</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {constraints.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-4">{getScopeBadge(c.scope)}</td>
                      <td className="py-2.5 pr-4">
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
                      </td>
                      <td className="py-2.5 pr-4">
                        {c.minTemperature ?? '—'}°C .. {c.maxTemperature ?? '—'}°C
                      </td>
                      <td className="py-2.5 pr-4">
                        {c.minHumidity ?? '—'}% .. {c.maxHumidity ?? '—'}%
                      </td>
                      <td className="py-2.5 pr-4">
                        {c.maxWeight ?? '—'} kg / {c.maxStackHeight ?? '—'} tiers
                      </td>
                      <td className="py-2.5 pr-4 max-w-xs truncate">
                        {c.specialHandlingNotes ?? '—'}
                      </td>
                      <td className="py-2.5 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            deleteMutation.mutate({
                              constraintId: c.id,
                              changeReason: 'Removed via UI',
                            })
                          }
                          disabled={deleteMutation.isPending}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

