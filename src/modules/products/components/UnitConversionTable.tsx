import React, { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Scale, Plus, Trash2, ArrowRight, Calculator, AlertCircle, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import {
  useUnitConversions,
  useAddUnitConversion,
  useRemoveUnitConversion,
  useCalculateBaseQuantity,
  useUoms,
} from '../hooks/useUnitConversions'

interface UnitConversionTableProps {
  productId: string
  baseUomId: string
  baseUomName: string
  variantId?: string | null
}

export function UnitConversionTable({
  productId,
  baseUomId,
  baseUomName,
  variantId,
}: UnitConversionTableProps) {
  const { t } = useTranslation()
  const { data: conversions = [], isLoading } = useUnitConversions(productId, variantId)
  const { data: allUoms = [] } = useUoms()
  const addConversionMutation = useAddUnitConversion()
  const removeConversionMutation = useRemoveUnitConversion()
  const calculateMutation = useCalculateBaseQuantity()

  const [isAdding, setIsAdding] = useState(false)
  const [fromUomId, setFromUomId] = useState('')
  const [factor, setFactor] = useState('')
  const [error, setError] = useState<string | null>(null)

  // Quick calculator state
  const [calcUomId, setCalcUomId] = useState('')
  const [calcQty, setCalcQty] = useState('')
  const [calcResult, setCalcResult] = useState<string | null>(null)

  const handleResetForm = () => {
    setIsAdding(false)
    setFromUomId('')
    setFactor('')
    setError(null)
  }

  const handleAddConversion = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!fromUomId || !factor.trim()) {
      setError(t('products.unitConversion.errMissingFields'))
      return
    }

    try {
      await addConversionMutation.mutateAsync({
        productId,
        variantId,
        fromUomId,
        toUomId: baseUomId,
        conversionFactor: factor.trim(),
      })
      handleResetForm()
    } catch (err: any) {
      setError(err?.message || t('products.unitConversion.errSave'))
    }
  }

  const handleRemoveConversion = async (conversionId: string) => {
    if (!confirm(t('products.unitConversion.confirmRemove'))) return
    try {
      await removeConversionMutation.mutateAsync({ conversionId })
    } catch (err: any) {
      alert(err?.message || t('products.unitConversion.errRemove'))
    }
  }

  const handleCalculate = async () => {
    if (!calcUomId || !calcQty.trim()) return
    try {
      const res = await calculateMutation.mutateAsync({
        productId,
        variantId,
        fromUomId: calcUomId,
        quantity: calcQty.trim(),
      })
      setCalcResult(`${res.baseQuantity} ${res.baseUomName}`)
    } catch (err: any) {
      setCalcResult(
        t('products.common.errorPrefix', {
          message: err?.message || t('products.unitConversion.errCalculation'),
        })
      )
    }
  }

  const availablePackagingUoms = useMemo(
    () => allUoms.filter((u) => u.id !== baseUomId),
    [allUoms, baseUomId]
  )

  const uomComboboxOptions: ComboboxOption[] = useMemo(() => {
    return availablePackagingUoms.map((u) => ({
      value: u.id,
      label: `${u.name} (${u.symbol || u.code})`,
      subLabel: u.categoryName
        ? t('products.unitConversion.codeSubLabel', {
            category: u.categoryName,
            code: u.code,
          })
        : t('products.unitConversion.codeOnlySubLabel', { code: u.code }),
      badge: u.categoryName,
      keywords: [u.name, u.code, u.symbol || '', u.categoryName],
    }))
  }, [availablePackagingUoms, t])

  const calcUomOptions: ComboboxOption[] = useMemo(() => {
    return conversions.map((c) => ({
      value: c.fromUomId,
      label: `${c.fromUomName} (${c.fromUomCode})`,
      subLabel: `1 ${c.fromUomCode} = ${c.conversionFactor} ${baseUomName}`,
      keywords: [c.fromUomName, c.fromUomCode],
    }))
  }, [conversions, baseUomName])

  const selectedUomName =
    allUoms.find((u) => u.id === fromUomId)?.name ||
    t('products.unitConversion.packagingUnitFallback')

  return (
    <div className="rounded-lg border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Scale className="h-5 w-5 text-primary" />
          <div>
            <h3 className="text-base font-semibold text-foreground">
              {t('products.unitConversion.title')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {t('products.unitConversion.baseStockingUnit')}{' '}
              <span className="font-semibold text-foreground">{baseUomName}</span>{' '}
              {t('products.unitConversion.precisionSuffix')}
            </p>
          </div>
        </div>

        {!isAdding && (
          <Button size="sm" variant="outline" onClick={() => setIsAdding(true)}>
            <Plus className="me-1 h-3.5 w-3.5" />
            {t('products.unitConversion.addRatioBtn')}
          </Button>
        )}
      </div>

      {/* Add Conversion Form */}
      {isAdding && (
        <form
          onSubmit={handleAddConversion}
          className="rounded-lg border bg-muted/30 p-4 space-y-3"
        >
          <h4 className="text-xs font-semibold text-foreground uppercase tracking-wide">
            {t('products.unitConversion.configureTitle')}
          </h4>

          {error && (
            <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('products.unitConversion.packagingUnitFromRequired')}
              </label>
              <Combobox
                options={uomComboboxOptions}
                value={fromUomId}
                onChange={setFromUomId}
                placeholder={t('products.unitConversion.searchPackagingPlaceholder')}
                searchPlaceholder={t('products.unitConversion.searchUnitDetailsPlaceholder')}
                emptyText={t('products.unitConversion.noPackagingAvailable')}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('products.unitConversion.baseQtyFactorRequired', { uom: baseUomName })}
              </label>
              <Input
                placeholder={t('products.unitConversion.factorPlaceholder')}
                value={factor}
                onChange={(e) => setFactor(e.target.value)}
                className="text-xs font-mono h-9"
                required
              />
            </div>
          </div>

          {fromUomId && factor && (
            <div className="rounded bg-primary/10 border border-primary/20 p-2 text-xs text-primary flex items-center gap-2">
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              <span>
                1 {selectedUomName} = <span className="font-mono font-bold">{factor}</span> {baseUomName}
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={handleResetForm}>
              {t('products.common.cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={addConversionMutation.isPending || !fromUomId || !factor}>
              {addConversionMutation.isPending
                ? t('products.common.saving')
                : t('products.unitConversion.saveRuleBtn')}
            </Button>
          </div>
        </form>
      )}

      {/* Conversions Table */}
      {isLoading ? (
        <div className="py-6 text-center text-xs text-muted-foreground">
          {t('products.unitConversion.loading')}
        </div>
      ) : conversions.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
          {t('products.unitConversion.emptyPrefix')}{' '}
          <span className="font-semibold text-foreground">{baseUomName}</span>.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-start text-xs">
            <thead className="border-b bg-muted/40 font-medium text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5">{t('products.unitConversion.colPackagingUnit')}</th>
                <th className="px-3 py-2.5">{t('products.unitConversion.colBaseUnit')}</th>
                <th className="px-3 py-2.5">{t('products.unitConversion.colExactRatio')}</th>
                <th className="px-3 py-2.5">{t('products.unitConversion.colEquation')}</th>
                <th className="px-3 py-2.5 text-end">{t('products.unitConversion.colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {conversions.map((c) => (
                <tr key={c.id} className="hover:bg-muted/20">
                  <td className="px-3 py-2.5 font-medium text-foreground">
                    {c.fromUomName} ({c.fromUomCode})
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">
                    {c.toUomName} ({c.toUomCode})
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs">
                    {c.conversionFactor}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground font-mono">
                    1 {c.fromUomCode} = {c.conversionFactor} {c.toUomCode}
                  </td>
                  <td className="px-3 py-2.5 text-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveConversion(c.id)}
                      className="text-muted-foreground hover:text-destructive h-7 w-7 p-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Live Precision Translation Calculator Widget */}
      {conversions.length > 0 && (
        <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-primary" />
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wide">
              {t('products.unitConversion.checkerTitle')}
            </h4>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            <Input
              placeholder={t('products.unitConversion.qtyPlaceholder')}
              value={calcQty}
              onChange={(e) => setCalcQty(e.target.value)}
              className="font-mono text-xs max-w-[140px] h-9"
            />
            <div className="w-full sm:w-64">
              <Combobox
                options={calcUomOptions}
                value={calcUomId}
                onChange={setCalcUomId}
                placeholder={t('products.unitConversion.selectPackagingPlaceholder')}
                searchPlaceholder={t('products.unitConversion.searchConfiguredPlaceholder')}
                emptyText={t('products.unitConversion.noPackagingConfigured')}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCalculate}
              disabled={!calcUomId || !calcQty}
            >
              {t('products.unitConversion.calculateBtn')}
            </Button>

            {calcResult && (
              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-primary rounded bg-primary/10 px-3 py-1.5 border border-primary/20">
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                <span>= {calcResult}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

