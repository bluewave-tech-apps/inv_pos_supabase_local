import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgePercent, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  getVariantTaxesServerFn,
  saveVariantTaxesServerFn,
} from '@/modules/taxes/api/tax-assignments.server'
import type { TaxAssignmentMode } from '@/modules/taxes/types/tax.types'
import { TaxErrorState, TaxLoadingState } from '../ui/TaxViewState'

interface LocalVariantAssignment {
  taxId: string | null
  taxGroupId: string | null
  priority: number
  isActive: boolean
}

export function VariantTaxOverridePanel({ variantId }: { variantId: string }) {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<TaxAssignmentMode>('INHERIT')
  const [rows, setRows] = useState<LocalVariantAssignment[]>([])

  const query = useQuery({
    queryKey: ['taxes', 'variant-assignments', variantId],
    queryFn: () => getVariantTaxesServerFn({ data: { variantId } }),
  })

  useEffect(() => {
    if (query.data) {
      setMode(query.data.taxAssignmentMode)
      setRows(
        query.data.assignments.map((a) => ({
          taxId: a.taxId,
          taxGroupId: a.taxGroupId,
          priority: a.priority,
          isActive: a.isActive,
        })),
      )
    }
  }, [query.data])

  const saveMutation = useMutation({
    mutationFn: () =>
      saveVariantTaxesServerFn({
        data: {
          variantId,
          data: {
            taxAssignmentMode: mode,
            assignments: mode === 'OVERRIDE' ? rows : [],
          },
        },
      }),
    onSuccess: () => {
      toast.success('Variant tax settings saved')
      queryClient.invalidateQueries({ queryKey: ['taxes', 'variant-assignments', variantId] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save variant tax settings')
    },
  })

  if (query.isLoading) return <TaxLoadingState label="Loading variant tax override..." />
  if (query.isError) {
    return (
      <TaxErrorState
        message={query.error instanceof Error ? query.error.message : 'Failed to load variant taxes'}
        onRetry={() => query.refetch()}
      />
    )
  }

  const taxMap = new Map(query.data?.availableTaxes.map((t) => [t.id, t]) ?? [])
  const groupMap = new Map(query.data?.availableGroups.map((g) => [g.id, g]) ?? [])

  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <BadgePercent className="h-4 w-4 text-primary" />
          Variant Tax Override
        </CardTitle>
        <Badge variant={mode === 'OVERRIDE' ? 'default' : 'outline'}>{mode}</Badge>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="space-y-1">
          <div className="text-muted-foreground font-medium">Inherited Product Taxes</div>
          {(query.data?.inheritedTaxes.length ?? 0) === 0 ? (
            <p className="text-muted-foreground">None</p>
          ) : (
            <div className="flex flex-wrap gap-1">
              {query.data?.inheritedTaxes.map((t) => (
                <Badge key={t.taxId} variant="secondary" className="font-mono">
                  {t.taxCode} ({Number(t.rate).toFixed(2)}%)
                </Badge>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 pt-1">
          <Select value={mode} onValueChange={(v) => setMode(v as TaxAssignmentMode)}>
            <SelectTrigger className="w-56 h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="INHERIT">Inherit from Product</SelectItem>
              <SelectItem value="OVERRIDE">Explicit Variant Override</SelectItem>
            </SelectContent>
          </Select>

          {mode === 'OVERRIDE' && (
            <Select
              onValueChange={(taxId) => {
                if (!rows.some((r) => r.taxId === taxId)) {
                  setRows((prev) => [
                    ...prev,
                    { taxId, taxGroupId: null, priority: (prev.length + 1) * 10, isActive: true },
                  ])
                }
              }}
            >
              <SelectTrigger className="w-48 h-8 text-xs">
                <SelectValue placeholder="Add override tax..." />
              </SelectTrigger>
              <SelectContent>
                {query.data?.availableTaxes.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.code} — {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {mode === 'OVERRIDE' && (
          <div className="space-y-1.5">
            {rows.length === 0 ? (
              <p className="text-amber-600 dark:text-amber-400">
                Explicit zero-tax override: 0 taxes will apply to this variant.
              </p>
            ) : (
              rows.map((row, idx) => {
                const tax = row.taxId ? taxMap.get(row.taxId) : null
                const grp = row.taxGroupId ? groupMap.get(row.taxGroupId) : null
                return (
                  <div
                    key={`${row.taxId ?? ''}-${row.taxGroupId ?? ''}-${idx}`}
                    className="flex items-center justify-between border rounded px-2 py-1"
                  >
                    <span>
                      {tax ? `${tax.code} — ${tax.name}` : grp ? `[Group] ${grp.code}` : 'Tax'}
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1">
                        <Checkbox
                          checked={row.isActive}
                          onCheckedChange={(v) =>
                            setRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, isActive: Boolean(v) } : r)),
                            )
                          }
                        />
                        Active
                      </label>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-destructive"
                        onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}

        <div className="border-t pt-2 space-y-1">
          <div className="text-muted-foreground font-medium">Effective Taxes</div>
          {(query.data?.effectiveTaxes.length ?? 0) === 0 ? (
            <Badge variant="outline">Zero Tax (0%)</Badge>
          ) : (
            <div className="flex flex-wrap gap-1">
              {query.data?.effectiveTaxes.map((t) => (
                <Badge key={t.taxId} variant="secondary" className="font-mono">
                  {t.taxCode}:{' '}
                  {t.calculationMethod === 'FIXED'
                    ? `${Number(t.fixedAmount ?? '0').toFixed(2)}/unit`
                    : `${Number(t.rate).toFixed(2)}%`}
                </Badge>
              ))}
            </div>
          )}
        </div>

        <PermissionGate permission="tax_assignments.manage">
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <Save className="h-3.5 w-3.5 mr-1.5" />
              {saveMutation.isPending ? 'Saving...' : 'Save Variant Tax'}
            </Button>
          </div>
        </PermissionGate>
      </CardContent>
    </Card>
  )
}
