import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgePercent, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  getProductTaxesServerFn,
  saveProductTaxesServerFn,
} from '@/modules/taxes/api/tax-assignments.server'
import { TaxErrorState, TaxLoadingState } from '../ui/TaxViewState'

interface LocalAssignmentRow {
  taxId: string | null
  taxGroupId: string | null
  priority: number
  isActive: boolean
}

export function ProductTaxAssignmentPanel({ productId }: { productId: string }) {
  const queryClient = useQueryClient()
  const [rows, setRows] = useState<LocalAssignmentRow[]>([])

  const query = useQuery({
    queryKey: ['taxes', 'product-assignments', productId],
    queryFn: () => getProductTaxesServerFn({ data: { productId } }),
  })

  useEffect(() => {
    if (query.data) {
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
      saveProductTaxesServerFn({
        data: { productId, data: { assignments: rows } },
      }),
    onSuccess: () => {
      toast.success('Product tax assignments saved')
      queryClient.invalidateQueries({ queryKey: ['taxes', 'product-assignments', productId] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save tax assignments')
    },
  })

  const addTax = (taxId: string) => {
    if (!taxId || rows.some((r) => r.taxId === taxId)) return
    setRows((prev) => [...prev, { taxId, taxGroupId: null, priority: (prev.length + 1) * 10, isActive: true }])
  }

  const addGroup = (taxGroupId: string) => {
    if (!taxGroupId || rows.some((r) => r.taxGroupId === taxGroupId)) return
    setRows((prev) => [...prev, { taxId: null, taxGroupId, priority: (prev.length + 1) * 10, isActive: true }])
  }

  if (query.isLoading) return <TaxLoadingState label="Loading product tax assignments..." />
  if (query.isError) {
    return (
      <TaxErrorState
        message={query.error instanceof Error ? query.error.message : 'Failed to load product taxes'}
        onRetry={() => query.refetch()}
      />
    )
  }

  const taxMap = new Map(query.data?.availableTaxes.map((t) => [t.id, t]) ?? [])
  const groupMap = new Map(query.data?.availableGroups.map((g) => [g.id, g]) ?? [])

  return (
    <Card>
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <BadgePercent className="h-4 w-4 text-primary" />
          Product Tax Configuration
        </CardTitle>
        <Badge variant="outline">{query.data?.effectiveTaxes.length ?? 0} Effective Taxes</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <PermissionGate permission="tax_assignments.manage">
          <div className="flex flex-wrap gap-2">
            <Select onValueChange={addTax}>
              <SelectTrigger className="w-52">
                <SelectValue placeholder="Add Tax..." />
              </SelectTrigger>
              <SelectContent>
                {query.data?.availableTaxes.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    <Plus className="h-3 w-3 inline mr-1" />
                    {t.code} — {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select onValueChange={addGroup}>
              <SelectTrigger className="w-52">
                <SelectValue placeholder="Add Tax Group..." />
              </SelectTrigger>
              <SelectContent>
                {query.data?.availableGroups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.code} — {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </PermissionGate>

        {rows.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No product-level taxes assigned (falls back to company default tax group if configured).
          </p>
        ) : (
          <div className="space-y-2">
            {rows.map((row, idx) => {
              const tax = row.taxId ? taxMap.get(row.taxId) : null
              const grp = row.taxGroupId ? groupMap.get(row.taxGroupId) : null
              return (
                <div
                  key={`${row.taxId ?? ''}-${row.taxGroupId ?? ''}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 border rounded-lg p-2.5 text-xs"
                >
                  <div>
                    <span className="font-medium">
                      {tax ? `${tax.code} — ${tax.name}` : grp ? `[Group] ${grp.code} — ${grp.name}` : 'Unknown'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      className="w-20 h-7 text-xs"
                      value={row.priority}
                      onChange={(e) => {
                        const val = Number(e.target.value)
                        setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, priority: val } : r)))
                      }}
                    />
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
                      className="h-7 w-7 text-destructive"
                      onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {(query.data?.effectiveTaxes.length ?? 0) > 0 && (
          <div className="border-t pt-3 space-y-1">
            <div className="text-xs font-medium text-muted-foreground">Resolved Effective Taxes</div>
            <div className="flex flex-wrap gap-1.5">
              {query.data?.effectiveTaxes.map((et) => (
                <Badge key={et.taxId} variant="secondary" className="text-xs font-mono">
                  {et.taxCode}:{' '}
                  {et.calculationMethod === 'FIXED'
                    ? `${Number(et.fixedAmount ?? '0').toFixed(2)}/unit`
                    : `${Number(et.rate).toFixed(2)}%`}
                  {et.effectiveFrom ? ` (${et.effectiveFrom})` : ''}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <PermissionGate permission="tax_assignments.manage">
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <Save className="h-3.5 w-3.5 mr-1.5" />
              {saveMutation.isPending ? 'Saving...' : 'Save Tax Assignments'}
            </Button>
          </div>
        </PermissionGate>
      </CardContent>
    </Card>
  )
}
