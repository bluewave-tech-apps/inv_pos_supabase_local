/**
 * Reorder Policy Editor & Hierarchical Resolution Simulator Component
 * Feature: 006-inventory-items-tracking
 */

import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import { AlertCircle, History, Sparkles, Trash2 } from 'lucide-react'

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
    testWarehouseId || null
  )
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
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
      reset({
        ...values,
        changeReason: '',
      })
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Failed to save reorder policy')
    }
  }

  return (
    <div className="space-y-5">
      {serverError && (
        <div className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {/* Upsert Reorder Policy Form */}
      {!isReadOnly && (
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="rounded-md border border-[#222d42] bg-[#111622] p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Configure Company Default or Warehouse Override Policy
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              Constraint: Min Stock &le; Reorder Point &le; Max Stock
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-slate-300 font-medium">Policy Scope</label>
              <select
                {...register('warehouseId')}
                className="w-full h-8 rounded border border-[#222d42] bg-[#0b0e14] px-2.5 text-xs text-white"
              >
                <option value="">Company-Wide Default Policy</option>
                {(lookups?.warehouses ?? []).map((w) => (
                  <option key={w.id} value={w.id}>
                    Override: [{w.warehouseCode}] {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-slate-300 font-medium">Planning Method</label>
              <select
                {...register('planningMethod')}
                className="w-full h-8 rounded border border-[#222d42] bg-[#0b0e14] px-2.5 text-xs text-white"
              >
                <option value="MIN_MAX">MIN_MAX (Static Thresholds)</option>
                <option value="DYNAMIC">DYNAMIC (Demand * Lead Time + Safety)</option>
                <option value="MANUAL">MANUAL Requisition</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-slate-300 font-medium">Change Reason / Justification</label>
              <Input
                {...register('changeReason')}
                placeholder="e.g., Q4 peak demand buffer"
                className="h-8 text-xs bg-[#0b0e14] border-[#222d42]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Min Stock</label>
              <Input
                type="number"
                step="any"
                {...register('minStock', { valueAsNumber: true })}
                className="h-8 text-xs font-mono bg-[#0b0e14] border-[#222d42]"
              />
              {errors.minStock && (
                <p className="text-rose-400 text-[10px]">{errors.minStock.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Safety Stock</label>
              <Input
                type="number"
                step="any"
                {...register('safetyStock', { valueAsNumber: true })}
                className="h-8 text-xs font-mono bg-[#0b0e14] border-[#222d42]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-amber-300 text-[11px] font-semibold">Reorder Point</label>
              <Input
                type="number"
                step="any"
                {...register('reorderPoint', { valueAsNumber: true })}
                className="h-8 text-xs font-mono bg-[#0b0e14] border-amber-500/40"
              />
              {errors.reorderPoint && (
                <p className="text-rose-400 text-[10px]">{errors.reorderPoint.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Max Stock</label>
              <Input
                type="number"
                step="any"
                {...register('maxStock', { valueAsNumber: true })}
                className="h-8 text-xs font-mono bg-[#0b0e14] border-[#222d42]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Reorder Qty</label>
              <Input
                type="number"
                step="any"
                {...register('reorderQuantity', { valueAsNumber: true })}
                className="h-8 text-xs font-mono bg-[#0b0e14] border-[#222d42]"
              />
              {errors.reorderQuantity && (
                <p className="text-rose-400 text-[10px]">{errors.reorderQuantity.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Lead Time (d)</label>
              <Input
                type="number"
                {...register('leadTimeDays', { valueAsNumber: true })}
                className="h-8 text-xs font-mono bg-[#0b0e14] border-[#222d42]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Avg Daily Demand</label>
              <Input
                type="number"
                step="any"
                {...register('averageDailyDemand', { valueAsNumber: true })}
                className="h-8 text-xs font-mono bg-[#0b0e14] border-[#222d42]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              size="sm"
              disabled={upsertMutation.isPending}
              className="h-8 text-xs bg-amber-400 text-slate-950 hover:bg-amber-300 font-semibold"
            >
              {upsertMutation.isPending ? 'Saving Policy...' : 'Save Reorder Policy'}
            </Button>
          </div>
        </form>
      )}

      {/* Active Policies Table */}
      <div className="rounded-md border border-[#222d42] bg-[#0f1420] overflow-hidden">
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
                <TableCell colSpan={9} className="text-center py-6 text-xs text-slate-400">
                  Loading reorder policies...
                </TableCell>
              </TableRow>
            ) : policies.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-6 text-xs text-slate-500">
                  No reorder policies configured. Item resolves as UNCONFIGURED.
                </TableCell>
              </TableRow>
            ) : (
              policies.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    {p.warehouseId ? (
                      <div className="flex items-center gap-2">
                        <AirtableBadge variant="amber" dot={false}>
                          WAREHOUSE OVERRIDE
                        </AirtableBadge>
                        <span className="text-xs font-medium text-white">
                          {p.warehouseName} ({p.warehouseCode})
                        </span>
                      </div>
                    ) : (
                      <AirtableBadge variant="purple" dot={true}>
                        COMPANY DEFAULT
                      </AirtableBadge>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-300">
                    {p.planningMethod}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-slate-200">
                    {p.minStock}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-slate-400">
                    {p.safetyStock}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-bold text-amber-400">
                    {p.reorderPoint}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-slate-200">
                    {p.maxStock}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-emerald-400">
                    {p.reorderQuantity}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-slate-400">
                    {p.leadTimeDays}d
                  </TableCell>
                  <TableCell className="text-right">
                    {!isReadOnly && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteMutation.mutate({ policyId: p.id })}
                        className="h-7 px-2 text-rose-400 hover:bg-rose-500/10"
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

      {/* Live Fallback Resolution Inspector */}
      <div className="rounded-md border border-[#222d42] bg-[#111622] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <span className="font-semibold text-white">Live Fallback Resolution Simulator:</span>
          <select
            value={testWarehouseId}
            onChange={(e) => setTestWarehouseId(e.target.value)}
            className="h-7 rounded border border-[#222d42] bg-[#0b0e14] px-2 text-xs text-white"
          >
            <option value="">Select warehouse to inspect effective policy...</option>
            {(lookups?.warehouses ?? []).map((w) => (
              <option key={w.id} value={w.id}>
                [{w.warehouseCode}] {w.name}
              </option>
            ))}
          </select>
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
                <span className="text-slate-300">
                  Min: <strong className="text-white">{resolvedPolicy.minStock}</strong>
                </span>
                <span className="text-amber-300">
                  ROP: <strong>{resolvedPolicy.reorderPoint}</strong>
                </span>
                <span className="text-slate-300">
                  Max: <strong className="text-white">{resolvedPolicy.maxStock}</strong>
                </span>
                <span className="text-emerald-300">
                  Order Qty: <strong>{resolvedPolicy.reorderQuantity}</strong>
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Reorder Policy Version History */}
      {history.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <History className="h-3.5 w-3.5 text-amber-400" />
            Immutable Reorder Policy Revision History ({history.length})
          </div>
          <div className="rounded-md border border-[#222d42] bg-[#0f1420] p-3 space-y-2 max-h-48 overflow-y-auto">
            {history.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between border-b border-[#1e2638] pb-1.5 last:border-0 text-[11px]"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-amber-400">{h.changeType}</span>
                  <span className="text-slate-300">{h.warehouseName}</span>
                  {h.changeReason && (
                    <span className="text-slate-400 italic">&ldquo;{h.changeReason}&rdquo;</span>
                  )}
                </div>
                <span className="font-mono text-slate-500">
                  {new Date(h.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

