import React, { useEffect } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { ArrowLeft, Save } from 'lucide-react'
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
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  createTaxServerFn,
  getTaxServerFn,
  listTaxLookupsServerFn,
  updateTaxServerFn,
} from '@/modules/taxes/api/tax-management.server'
import { TaxErrorState, TaxLoadingState } from '../ui/TaxViewState'

interface TaxFormValues {
  code: string
  name: string
  description: string
  taxTypeId: number
  taxCategoryId: number
  jurisdictionId: string
  calculationMethod: 'PERCENTAGE' | 'FIXED'
  isCompound: boolean
  calculationSequence: number
  isActive: boolean
  initialRate: string
  initialFixedAmount: string
  initialEffectiveFrom: string
}

export function TaxFormPage({ taxId }: { taxId?: string }) {
  const isEdit = Boolean(taxId)
  const { t } = useTranslation('taxes')
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const lookupsQuery = useQuery({
    queryKey: ['taxes', 'lookups'],
    queryFn: () => listTaxLookupsServerFn(),
  })

  const taxQuery = useQuery({
    queryKey: ['taxes', 'detail', taxId],
    queryFn: () => getTaxServerFn({ data: taxId! }),
    enabled: isEdit,
  })

  const form = useForm<TaxFormValues>({
    defaultValues: {
      code: '',
      name: '',
      description: '',
      taxTypeId: 1,
      taxCategoryId: 1,
      jurisdictionId: '',
      calculationMethod: 'PERCENTAGE',
      isCompound: false,
      calculationSequence: 100,
      isActive: true,
      initialRate: '14',
      initialFixedAmount: '',
      initialEffectiveFrom: new Date().toISOString().slice(0, 10),
    },
  })

  useEffect(() => {
    if (taxQuery.data) {
      form.reset({
        code: taxQuery.data.code,
        name: taxQuery.data.name,
        description: taxQuery.data.description ?? '',
        taxTypeId: taxQuery.data.taxTypeId,
        taxCategoryId: taxQuery.data.taxCategoryId,
        jurisdictionId: taxQuery.data.jurisdictionId ?? '',
        calculationMethod: taxQuery.data.calculationMethod,
        isCompound: taxQuery.data.isCompound,
        calculationSequence: taxQuery.data.calculationSequence,
        isActive: taxQuery.data.isActive,
        initialRate: taxQuery.data.currentRate ?? '0',
        initialFixedAmount: taxQuery.data.currentFixedAmount ?? '',
        initialEffectiveFrom:
          taxQuery.data.effectiveFrom ?? new Date().toISOString().slice(0, 10),
      })
    } else if (lookupsQuery.data && !isEdit) {
      form.setValue('taxTypeId', lookupsQuery.data.taxTypes[0]?.id ?? 1)
      form.setValue('taxCategoryId', lookupsQuery.data.taxCategories[0]?.id ?? 1)
    }
  }, [taxQuery.data, lookupsQuery.data, isEdit, form])

  const saveMutation = useMutation({
    mutationFn: async (values: TaxFormValues) => {
      if (isEdit && taxId) {
        return updateTaxServerFn({
          data: {
            taxId,
            data: {
              code: values.code,
              name: values.name,
              description: values.description || null,
              taxTypeId: Number(values.taxTypeId),
              taxCategoryId: Number(values.taxCategoryId),
              jurisdictionId: values.jurisdictionId || null,
              calculationMethod: values.calculationMethod,
              isCompound: values.isCompound,
              calculationSequence: Number(values.calculationSequence),
              isActive: values.isActive,
            },
          },
        })
      }

      return createTaxServerFn({
        data: {
          code: values.code,
          name: values.name,
          description: values.description || null,
          taxTypeId: Number(values.taxTypeId),
          taxCategoryId: Number(values.taxCategoryId),
          jurisdictionId: values.jurisdictionId || null,
          calculationMethod: values.calculationMethod,
          isCompound: values.isCompound,
          calculationSequence: Number(values.calculationSequence),
          isActive: values.isActive,
          initialRate: {
            rate: values.calculationMethod === 'FIXED' ? '0' : values.initialRate || '0',
            fixedAmount:
              values.calculationMethod === 'FIXED'
                ? values.initialFixedAmount || '0'
                : null,
            effectiveFrom: values.initialEffectiveFrom,
          },
        },
      })
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Tax updated' : 'Tax created')
      queryClient.invalidateQueries({ queryKey: ['taxes'] })
      navigate({ to: '/taxes' })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save tax')
    },
  })

  const method = form.watch('calculationMethod')

  return (
    <ScreenGuard screenKey={isEdit ? 'taxes.edit' : 'taxes.create'}>
      <div className="p-6 max-w-3xl space-y-6">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link to="/taxes">
              <ArrowLeft className="h-4 w-4 mr-1" />
              Back
            </Link>
          </Button>
          <h1 className="text-2xl font-bold">
            {isEdit ? t('pages.editTitle') : t('pages.createTitle')}
          </h1>
        </div>

        {(lookupsQuery.isLoading || (isEdit && taxQuery.isLoading)) ? (
          <TaxLoadingState />
        ) : (isEdit && taxQuery.isError) ? (
          <TaxErrorState
            message={taxQuery.error instanceof Error ? taxQuery.error.message : 'Tax not found'}
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>{isEdit ? taxQuery.data?.name : t('pages.createTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={form.handleSubmit((vals) => saveMutation.mutate(vals))}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>{t('fields.code')}</Label>
                    <Input {...form.register('code', { required: true })} placeholder="VAT_14" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t('fields.name')}</Label>
                    <Input {...form.register('name', { required: true })} placeholder="Standard VAT 14%" />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>{t('fields.taxType')}</Label>
                    <Select
                      value={String(form.watch('taxTypeId'))}
                      onValueChange={(v) => form.setValue('taxTypeId', Number(v))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {lookupsQuery.data?.taxTypes.map((tt) => (
                          <SelectItem key={tt.id} value={String(tt.id)}>
                            {tt.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>{t('fields.taxCategory')}</Label>
                    <Select
                      value={String(form.watch('taxCategoryId'))}
                      onValueChange={(v) => form.setValue('taxCategoryId', Number(v))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {lookupsQuery.data?.taxCategories.map((tc) => (
                          <SelectItem key={tc.id} value={String(tc.id)}>
                            {tc.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>{t('fields.method')}</Label>
                    <Select
                      value={method}
                      onValueChange={(v) =>
                        form.setValue('calculationMethod', v as 'PERCENTAGE' | 'FIXED')
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PERCENTAGE">PERCENTAGE</SelectItem>
                        <SelectItem value="FIXED">FIXED</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>{t('fields.sequence')}</Label>
                    <Input
                      type="number"
                      min={0}
                      {...form.register('calculationSequence', { valueAsNumber: true })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t('fields.jurisdiction')}</Label>
                    <Select
                      value={form.watch('jurisdictionId') || '__none__'}
                      onValueChange={(v) =>
                        form.setValue('jurisdictionId', v === '__none__' ? '' : v)
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Company Local (Optional)</SelectItem>
                        {lookupsQuery.data?.jurisdictions.map((j) => (
                          <SelectItem key={j.id} value={j.id}>
                            {j.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {!isEdit && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t pt-4">
                    {method === 'PERCENTAGE' ? (
                      <div className="space-y-1.5">
                        <Label>{t('fields.rate')}</Label>
                        <Input {...form.register('initialRate')} placeholder="14.00" />
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <Label>{t('fields.fixedAmount')}</Label>
                        <Input {...form.register('initialFixedAmount')} placeholder="5.00" />
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label>{t('fields.effectiveFrom')}</Label>
                      <Input type="date" {...form.register('initialEffectiveFrom')} />
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-6 pt-2">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.watch('isCompound')}
                      onCheckedChange={(v) => form.setValue('isCompound', Boolean(v))}
                    />
                    {t('fields.isCompound')}
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.watch('isActive')}
                      onCheckedChange={(v) => form.setValue('isActive', Boolean(v))}
                    />
                    {t('status.active')}
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-4">
                  <Button type="button" variant="outline" asChild>
                    <Link to="/taxes">{t('actions.cancel')}</Link>
                  </Button>
                  <Button type="submit" disabled={saveMutation.isPending}>
                    <Save className="h-4 w-4 mr-1.5" />
                    {saveMutation.isPending ? t('actions.saving') : t('actions.save')}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </ScreenGuard>
  )
}
