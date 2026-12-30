import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Save, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PermissionGate, ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  getTaxSettingsServerFn,
  listTaxGroupsServerFn,
  updateTaxSettingsServerFn,
} from '@/modules/taxes/api/tax-management.server'
import type { UpdateTaxSettingsDto } from '@/modules/taxes/types/tax.types'
import { TaxErrorState, TaxLoadingState } from '../ui/TaxViewState'

export function TaxSettingsPage() {
  const { t } = useTranslation('taxes')
  const queryClient = useQueryClient()

  const settingsQuery = useQuery({
    queryKey: ['taxes', 'settings'],
    queryFn: () => getTaxSettingsServerFn(),
  })

  const groupsQuery = useQuery({
    queryKey: ['taxes', 'groups'],
    queryFn: () => listTaxGroupsServerFn(),
  })

  const [form, setForm] = useState<UpdateTaxSettingsDto | null>(null)

  useEffect(() => {
    if (settingsQuery.data) {
      setForm({
        defaultPricingMode: settingsQuery.data.defaultPricingMode,
        roundingMethod: settingsQuery.data.roundingMethod,
        roundingPrecision: settingsQuery.data.roundingPrecision,
        roundingLevel: settingsQuery.data.roundingLevel,
        zeroValueFixedTaxPolicy: settingsQuery.data.zeroValueFixedTaxPolicy,
        ruleConflictPolicy: settingsQuery.data.ruleConflictPolicy,
        allowManualTaxOverride: settingsQuery.data.allowManualTaxOverride,
        requireOverrideApproval: settingsQuery.data.requireOverrideApproval,
        requireExemptionApproval: settingsQuery.data.requireExemptionApproval,
        allowSelfApprovalExemption: settingsQuery.data.allowSelfApprovalExemption,
        allowSelfApprovalOverride: settingsQuery.data.allowSelfApprovalOverride,
        defaultTaxGroupId: settingsQuery.data.defaultTaxGroupId,
      })
    }
  }, [settingsQuery.data])

  const saveMutation = useMutation({
    mutationFn: (payload: UpdateTaxSettingsDto) =>
      updateTaxSettingsServerFn({ data: payload }),
    onSuccess: () => {
      toast.success('Tax settings saved')
      queryClient.invalidateQueries({ queryKey: ['taxes', 'settings'] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings')
    },
  })

  return (
    <ScreenGuard screenKey="taxes.settings">
      <div className="p-6 max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Settings className="h-6 w-6 text-primary" />
            {t('pages.settingsTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure default pricing mode, financial rounding rules, conflict policy, and override governance
          </p>
        </div>

        {settingsQuery.isLoading || !form ? (
          <TaxLoadingState />
        ) : settingsQuery.isError ? (
          <TaxErrorState
            message={settingsQuery.error instanceof Error ? settingsQuery.error.message : 'Failed to load settings'}
            onRetry={() => settingsQuery.refetch()}
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('pages.settingsTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>{t('fields.pricingMode')}</Label>
                  <Select
                    value={form.defaultPricingMode}
                    onValueChange={(v) =>
                      setForm({ ...form, defaultPricingMode: v as UpdateTaxSettingsDto['defaultPricingMode'] })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EXCLUSIVE">EXCLUSIVE</SelectItem>
                      <SelectItem value="INCLUSIVE">INCLUSIVE</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>{t('fields.roundingMethod')}</Label>
                  <Select
                    value={form.roundingMethod}
                    onValueChange={(v) =>
                      setForm({ ...form, roundingMethod: v as UpdateTaxSettingsDto['roundingMethod'] })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="HALF_UP">HALF_UP</SelectItem>
                      <SelectItem value="HALF_EVEN">HALF_EVEN</SelectItem>
                      <SelectItem value="UP">UP</SelectItem>
                      <SelectItem value="DOWN">DOWN</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>{t('fields.roundingPrecision')}</Label>
                  <Input
                    type="number"
                    min={0}
                    max={4}
                    value={form.roundingPrecision}
                    onChange={(e) =>
                      setForm({ ...form, roundingPrecision: Number(e.target.value) })
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>{t('fields.roundingLevel')}</Label>
                  <Select
                    value={form.roundingLevel}
                    onValueChange={(v) =>
                      setForm({ ...form, roundingLevel: v as UpdateTaxSettingsDto['roundingLevel'] })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="LINE">LINE</SelectItem>
                      <SelectItem value="DOCUMENT_TAX_SUMMARY">DOCUMENT_TAX_SUMMARY</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>{t('fields.zeroValueFixedTaxPolicy')}</Label>
                  <Select
                    value={form.zeroValueFixedTaxPolicy}
                    onValueChange={(v) =>
                      setForm({
                        ...form,
                        zeroValueFixedTaxPolicy: v as UpdateTaxSettingsDto['zeroValueFixedTaxPolicy'],
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="WAIVE">WAIVE</SelectItem>
                      <SelectItem value="APPLY">APPLY</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>{t('fields.ruleConflictPolicy')}</Label>
                  <Select
                    value={form.ruleConflictPolicy}
                    onValueChange={(v) =>
                      setForm({
                        ...form,
                        ruleConflictPolicy: v as UpdateTaxSettingsDto['ruleConflictPolicy'],
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="USE_HIGHEST_PRIORITY">USE_HIGHEST_PRIORITY</SelectItem>
                      <SelectItem value="COMBINE">COMBINE</SelectItem>
                      <SelectItem value="STOP_ON_FIRST_MATCH">STOP_ON_FIRST_MATCH</SelectItem>
                      <SelectItem value="FAIL_ON_CONFLICT">FAIL_ON_CONFLICT</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <Label>Default Tax Group</Label>
                  <Select
                    value={form.defaultTaxGroupId ?? '__none__'}
                    onValueChange={(v) =>
                      setForm({ ...form, defaultTaxGroupId: v === '__none__' ? null : v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">None (Require explicit product assignment)</SelectItem>
                      {groupsQuery.data?.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.code} — {g.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t pt-4">
                {(
                  [
                    ['allowManualTaxOverride', t('fields.allowManualTaxOverride')],
                    ['requireOverrideApproval', t('fields.requireOverrideApproval')],
                    ['requireExemptionApproval', t('fields.requireExemptionApproval')],
                    ['allowSelfApprovalExemption', t('fields.allowSelfApprovalExemption')],
                    ['allowSelfApprovalOverride', t('fields.allowSelfApprovalOverride')],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={Boolean(form[key])}
                      onCheckedChange={(v) => setForm({ ...form, [key]: Boolean(v) })}
                    />
                    {label}
                  </label>
                ))}
              </div>

              <PermissionGate permission="tax_settings.update">
                <div className="flex justify-end">
                  <Button
                    disabled={saveMutation.isPending}
                    onClick={() => saveMutation.mutate(form)}
                  >
                    <Save className="h-4 w-4 mr-1.5" />
                    {saveMutation.isPending ? t('actions.saving') : t('actions.save')}
                  </Button>
                </div>
              </PermissionGate>
            </CardContent>
          </Card>
        )}
      </div>
    </ScreenGuard>
  )
}
