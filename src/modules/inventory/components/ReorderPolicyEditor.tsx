/**
 * Reorder Policy Editor & Hierarchical Resolution Simulator Component
 * Feature: 006-inventory-items-tracking
 */

import React, { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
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
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import {
  SaveReorderPolicySchema,
  type SaveReorderPolicyInput,
} from '../schemas/inventory-reorder.schema'
import {
  useReorderPoliciesQuery,
  useReorderPolicyHistoryQuery,
  useResolveReorderPolicyQuery,
  useUpsertReorderPolicyMutation,
  useDeleteReorderPolicyMutation,
} from '../queries/useInventoryReorder'
import { useInventoryOnboardingLookupsQuery } from '../queries/useInventoryItems'
import { AlertCircle, AlertTriangle, History, Loader2, Sparkles, Trash2 } from 'lucide-react'

interface ReorderPolicyEditorProps {
  inventoryItemId: string
  isReadOnly?: boolean
}

export function ReorderPolicyEditor({
  inventoryItemId,
  isReadOnly = false,
}: ReorderPolicyEditorProps) {
  const { data: policies = [], isLoading } = useReorderPoliciesQuery(inventoryItemId)
  const { data: history = [] } = useReorderPolicyHistoryQuery(inventoryItemId)
  const { data: lookups } = useInventoryOnboardingLookupsQuery()

  const upsertMutation = useUpsertReorderPolicyMutation(inventoryItemId)
  const deleteMutation = useDeleteReorderPolicyMutation(inventoryItemId)

  const [testWarehouseId, setTestWarehouseId] = useState<string>('')
  const { data: resolvedPolicy } = useResolveReorderPolicyQuery(
    inventoryItemId,
    testWarehouseId || null,
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const [deletePolicyId, setDeletePolicyId] = useState<string | null>(null)

  const warehouseScopeOptions: ComboboxOption[] = useMemo(
    () => [
      {
        value: '',
        label: 'Company-Wide Default Policy',
        subLabel: 'Fallback when no warehouse override exists',
        badge: 'DEFAULT',
      },
      ...(lookups?.warehouses ?? []).map((w) => ({
        value: w.id,
        label: w.name,
        subLabel: w.branchName,
        badge: w.warehouseCode,
        keywords: [w.warehouseCode, w.name, w.branchName],
      })),
    ],
    [lookups?.warehouses],
  )

  const simulatorWarehouseOptions: ComboboxOption[] = useMemo(
    () =>
      (lookups?.warehouses ?? []).map((w) => ({
        value: w.id,
        label: w.name,
        subLabel: w.branchName,
        badge: w.warehouseCode,
        keywords: [w.warehouseCode, w.name],
      })),
    [lookups?.warehouses],
  )

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SaveReorderPolicyInput>({
    resolver: zodResolver(SaveReorderPolicySchema),
    defaultValues: {
      inventoryItemId,
      warehouseId: null,
      planningMethod: 'MIN_MAX',
      minStock: 20,
      safetyStock: 10,
      reorderPoint: 50,
      maxStock: 200,
      reorderQuantity: 100,
      leadTimeDays: 7,
      averageDailyDemand: 5,
      changeReason: '',
    },
  })

  const onSubmit = async (values: SaveReorderPolicyInput) => {
    setServerError(null)
    try {
      await upsertMutation.mutateAsync({
        ...values,
        inventoryItemId,
        warehouseId: values.warehouseId ? values.warehouseId : null,
      })
      toast.success('Reorder policy saved.')
      reset({
        ...values,
        changeReason: '',
      })
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Failed to save reorder policy')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletePolicyId) return
    try {
      await deleteMutation.mutateAsync({ policyId: deletePolicyId })
      toast.success('Reorder policy removed.')
      setDeletePolicyId(null)
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Failed to delete reorder policy')
    }
  }

  return (
    <div className="space-y-5">
      {serverError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      )}

      {/* Upsert Reorder Policy Form */}
      {!isReadOnly && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <CardTitle className="text-sm text-primary uppercase tracking-wider font-mono">
                Configure Company Default or Warehouse Override Policy
              </CardTitle>
              <span className="font-mono text-[11px] text-muted-foreground">
                Constraint: Min Stock &le; Reorder Point &le; Max Stock
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Policy Scope</Label>
                  <Controller
                    control={control}
                    name="warehouseId"
                    render={({ field }) => (
                      <Combobox
                        options={warehouseScopeOptions}
                        value={field.value ?? ''}
                        onChange={(val) => field.onChange(val || null)}
                        placeholder="Company-Wide Default Policy"
                        searchPlaceholder="Search warehouse scope..."
                        triggerClassName="h-9 text-xs"
                      />
                    )}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Planning Method</Label>
                  <Controller
                    control={control}
                    name="planningMethod"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="Select method" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="MIN_MAX">MIN_MAX (Static Thresholds)</SelectItem>
                          <SelectItem value="DYNAMIC">
                            DYNAMIC (Demand * Lead Time + Safety)
                          </SelectItem>
                          <SelectItem value="MANUAL">MANUAL Requisition</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Change Reason / Justification</Label>
                  <Input
                    {...register('changeReason')}
                    placeholder="e.g., Q4 peak demand buffer"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-muted-foreground">Min Stock</Label>
                  <Input
                    type="number"
                    step="any"
                    {...register('minStock', { valueAsNumber: true })}
                    className="h-9 text-xs font-mono"
                  />
                  {errors.minStock && (
                    <p className="text-destructive text-[10px]">{errors.minStock.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[11px] text-muted-foreground">Safety Stock</Label>
                  <Input
                    type="number"
                    step="any"
                    {...register('safetyStock', { valueAsNumber: true })}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[11px] text-primary font-semibold">Reorder Point</Label>
                  <Input
                    type="number"
                    step="any"
                    {...register('reorderPoint', { valueAsNumber: true })}
                    className="h-9 text-xs font-mono border-primary/50"
                  />
                  {errors.reorderPoint && (
                    <p className="text-destructive text-[10px]">{errors.reorderPoint.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[11px] text-muted-foreground">Max Stock</Label>
                  <Input
                    type="number"
                    step="any"
                    {...register('maxStock', { valueAsNumber: true })}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[11px] text-muted-foreground">Reorder Qty</Label>
                  <Input
                    type="number"
                    step="any"
                    {...register('reorderQuantity', { valueAsNumber: true })}
                    className="h-9 text-xs font-mono"
                  />
                  {errors.reorderQuantity && (
                    <p className="text-destructive text-[10px]">{errors.reorderQuantity.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[11px] text-muted-foreground">Lead Time (d)</Label>
                  <Input
                    type="number"
                    {...register('leadTimeDays', { valueAsNumber: true })}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label className="text-[11px] text-muted-foreground">Avg Daily Demand</Label>
                  <Input
                    type="number"
                    step="any"
                    {...register('averageDailyDemand', { valueAsNumber: true })}
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <Button
                  type="submit"
                  size="sm"
                  disabled={upsertMutation.isPending}
                  className="h-8 text-xs font-semibold w-full sm:w-auto"
                >
                  {upsertMutation.isPending && (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  )}
                  {upsertMutation.isPending ? 'Saving Policy...' : 'Save Reorder Policy'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Active Policies Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Policy Tier / Scope</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Min Stock</TableHead>
                <TableHead className="text-right">Safety Stock</TableHead>
                <TableHead className="text-right">Reorder Point</TableHead>
                <TableHead className="text-right">Max Stock</TableHead>
                <TableHead className="text-right">Reorder Qty</TableHead>
                <TableHead className="text-right">Lead Time</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-6 text-xs text-muted-foreground">
                    Loading reorder policies...
                  </TableCell>
                </TableRow>
              ) : policies.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-6 text-xs text-muted-foreground">
                    No reorder policies configured. Item resolves as UNCONFIGURED.
                  </TableCell>
                </TableRow>
              ) : (
                policies.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      {p.warehouseId ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <AirtableBadge variant="amber" dot={false}>
                            WAREHOUSE OVERRIDE
                          </AirtableBadge>
                          <span className="text-xs font-medium text-foreground">
                            {p.warehouseName} ({p.warehouseCode})
                          </span>
                        </div>
                      ) : (
                        <AirtableBadge variant="purple" dot={true}>
                          COMPANY DEFAULT
                        </AirtableBadge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {p.planningMethod}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">{p.minStock}</TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground">
                      {p.safetyStock}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-primary">
                      {p.reorderPoint}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">{p.maxStock}</TableCell>
                    <TableCell className="text-right font-mono text-xs text-emerald-600 dark:text-emerald-400">
                      {p.reorderQuantity}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground">
                      {p.leadTimeDays}d
                    </TableCell>
                    <TableCell className="text-right">
                      {!isReadOnly && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeletePolicyId(p.id)}
                          className="h-7 px-2 text-destructive hover:bg-destructive/10"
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

      {/* Live Fallback Resolution Inspector */}
      <Card>
        <CardContent className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
            <div className="flex items-center gap-1.5 shrink-0">
              <Sparkles className="h-4 w-4 text-primary" />
              <span className="font-semibold text-foreground">
                Live Fallback Resolution Simulator:
              </span>
            </div>
            <div className="w-full sm:w-72">
              <Combobox
                options={simulatorWarehouseOptions}
                value={testWarehouseId}
                onChange={setTestWarehouseId}
                allowClear
                placeholder="Select warehouse to inspect policy..."
                searchPlaceholder="Search warehouse..."
                triggerClassName="h-8 text-xs"
              />
            </div>
          </div>

          {resolvedPolicy && (
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
              <AirtableBadge
                variant={
                  resolvedPolicy.resolutionOrigin === 'WAREHOUSE_OVERRIDE'
                    ? 'amber'
                    : resolvedPolicy.resolutionOrigin === 'COMPANY_DEFAULT'
                      ? 'purple'
                      : 'slate'
                }
                dot={true}
              >
                {resolvedPolicy.resolutionOrigin}
              </AirtableBadge>
              {resolvedPolicy.isConfigured && (
                <>
                  <span className="text-muted-foreground">
                    Min: <strong className="text-foreground">{resolvedPolicy.minStock}</strong>
                  </span>
                  <span className="text-primary">
                    ROP: <strong>{resolvedPolicy.reorderPoint}</strong>
                  </span>
                  <span className="text-muted-foreground">
                    Max: <strong className="text-foreground">{resolvedPolicy.maxStock}</strong>
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Order Qty: <strong>{resolvedPolicy.reorderQuantity}</strong>
                  </span>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Reorder Policy Version History */}
      {history.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-primary" />
              Immutable Reorder Policy Revision History ({history.length})
            </CardTitle>
            <CardDescription>Audit log of threshold and policy edits.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 max-h-48 overflow-y-auto">
            {history.map((h) => (
              <div
                key={h.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border pb-2 last:border-0 text-[11px] gap-1"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-primary">{h.changeType}</span>
                  <span className="text-foreground">{h.warehouseName}</span>
                  {h.changeReason && (
                    <span className="text-muted-foreground italic">
                      &ldquo;{h.changeReason}&rdquo;
                    </span>
                  )}
                </div>
                <span className="font-mono text-muted-foreground">
                  {new Date(h.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <AlertDialog
        open={Boolean(deletePolicyId)}
        onOpenChange={(open) => !open && !deleteMutation.isPending && setDeletePolicyId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-4 h-4" />
              Delete Reorder Policy?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the selected reorder threshold rule. Affected facilities will fall back
              to the company default or become unconfigured.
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
              Delete Policy
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
