import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgePercent, Save, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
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

export function VariantTaxOverridePanel({
  variantId,
  compact = false,
}: {
  variantId: string
  compact?: boolean
}) {
  const { t } = useTranslation('taxes')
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
      toast.success(t('variantOverride.toastSaved'))
      queryClient.invalidateQueries({ queryKey: ['taxes', 'variant-assignments', variantId] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t('variantOverride.errSaveFailed'))
    },
  })

  if (query.isLoading) return <TaxLoadingState label={t('variantOverride.loading')} />
  if (query.isError) {
    return (
      <TaxErrorState
        message={
          query.error instanceof Error ? query.error.message : t('variantOverride.errLoadFailed')
        }
        onRetry={() => query.refetch()}
      />
    )
  }

  const taxMap = new Map(query.data?.availableTaxes.map((tax) => [tax.id, tax]) ?? [])
  const groupMap = new Map(query.data?.availableGroups.map((g) => [g.id, g]) ?? [])

  return (
    <Card className={compact ? 'border bg-muted/10' : undefined}>
      <CardHeader
        className={
          compact
            ? 'p-4 pb-2.5 flex flex-row flex-wrap items-center justify-between gap-2 space-y-0'
            : 'pb-2 flex flex-row flex-wrap items-center justify-between gap-2 space-y-0'
        }
      >
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <BadgePercent className="h-4 w-4 text-primary shrink-0" />
          <span>{t('variantOverride.title')}</span>
        </CardTitle>
        <Badge variant={mode === 'OVERRIDE' ? 'default' : 'outline'}>
          {mode === 'OVERRIDE'
            ? t('variantOverride.modeOverride')
            : t('variantOverride.modeInherit')}
        </Badge>
      </CardHeader>
      <CardContent className={compact ? 'p-4 pt-1 space-y-3 text-xs' : 'space-y-3 text-xs'}>
        <div className="space-y-1">
          <div className="text-muted-foreground font-medium">
            {t('variantOverride.inheritedProductTaxes')}
          </div>
          {(query.data?.inheritedTaxes.length ?? 0) === 0 ? (
            <p className="text-muted-foreground">{t('variantOverride.none')}</p>
          ) : (
            <div className="flex flex-wrap gap-1">
              {query.data?.inheritedTaxes.map((tax) => (
                <Badge key={tax.taxId} variant="secondary" className="font-mono" dir="ltr">
                  {tax.taxCode} ({Number(tax.rate).toFixed(2)}%)
                </Badge>
              ))}
            </div>
          )}
        </div>

        <div
          className={
            mode === 'OVERRIDE'
              ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1'
              : 'grid grid-cols-1 pt-1'
          }
        >
          <div className="min-w-0">
            <Select value={mode} onValueChange={(v) => setMode(v as TaxAssignmentMode)}>
              <SelectTrigger className="w-full h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="INHERIT">{t('variantOverride.modeInheritOption')}</SelectItem>
                <SelectItem value="OVERRIDE">{t('variantOverride.modeOverrideOption')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {mode === 'OVERRIDE' && (
            <div className="min-w-0">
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
                <SelectTrigger className="w-full h-9 text-xs">
                  <SelectValue placeholder={t('variantOverride.addOverrideTaxPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {query.data?.availableTaxes.map((tax) => (
                    <SelectItem key={tax.id} value={tax.id}>
                      {tax.code} — {tax.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {mode === 'OVERRIDE' && (
          <div className={compact ? 'space-y-1.5 max-h-40 overflow-y-auto pe-1' : 'space-y-1.5'}>
            {rows.length === 0 ? (
              <p className="text-amber-600 dark:text-amber-400">
                {t('variantOverride.zeroTaxOverrideNotice')}
              </p>
            ) : (
              rows.map((row, idx) => {
                const tax = row.taxId ? taxMap.get(row.taxId) : null
                const grp = row.taxGroupId ? groupMap.get(row.taxGroupId) : null
                const label = tax
                  ? `${tax.code} — ${tax.name}`
                  : grp
                    ? `${t('variantOverride.groupPrefix')} ${grp.code}`
                    : t('variantOverride.fallbackTax')
                const rowKey = `${row.taxId ?? ''}-${row.taxGroupId ?? ''}-${row.priority}`
                const checkboxId = `tax-override-active-${variantId}-${rowKey}`
                return (
                  <div
                    key={rowKey}
                    className="flex items-center justify-between gap-2 border rounded-md px-2.5 py-1.5 bg-background/60"
                  >
                    <span className="min-w-0 truncate" title={label}>
                      {label}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <label
                        htmlFor={checkboxId}
                        className="flex items-center gap-1 cursor-pointer"
                      >
                        <Checkbox
                          id={checkboxId}
                          checked={row.isActive}
                          onCheckedChange={(v) =>
                            setRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, isActive: Boolean(v) } : r)),
                            )
                          }
                        />
                        <span>{t('variantOverride.active')}</span>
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
          <div className="text-muted-foreground font-medium">
            {t('variantOverride.effectiveTaxes')}
          </div>
          {(query.data?.effectiveTaxes.length ?? 0) === 0 ? (
            <Badge variant="outline">{t('variantOverride.zeroTaxBadge')}</Badge>
          ) : (
            <div className="flex flex-wrap gap-1">
              {query.data?.effectiveTaxes.map((tax) => (
                <Badge key={tax.taxId} variant="secondary" className="font-mono" dir="ltr">
                  {tax.taxCode}:{' '}
                  {tax.calculationMethod === 'FIXED'
                    ? `${Number(tax.fixedAmount ?? '0').toFixed(2)}/${t('variantOverride.perUnit')}`
                    : `${Number(tax.rate).toFixed(2)}%`}
                </Badge>
              ))}
            </div>
          )}
        </div>

        <PermissionGate permission="tax_assignments.manage">
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              size="sm"
              className="w-full sm:w-auto"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <Save className="h-3.5 w-3.5 me-1.5" />
              {saveMutation.isPending
                ? t('variantOverride.saving')
                : t('variantOverride.saveVariantTax')}
            </Button>
          </div>
        </PermissionGate>
      </CardContent>
    </Card>
  )
}
