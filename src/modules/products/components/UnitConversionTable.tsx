import React, { useState, useMemo } from 'react'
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
      setError('Please select packaging unit and specify a conversion factor.')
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
      setError(err?.message || 'Failed to save unit conversion')
    }
  }

  const handleRemoveConversion = async (conversionId: string) => {
    if (!confirm('Are you sure you want to remove this conversion ratio?')) return
    try {
      await removeConversionMutation.mutateAsync({ conversionId })
    } catch (err: any) {
      alert(err?.message || 'Failed to remove unit conversion')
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
      setCalcResult(`Error: ${err?.message || 'Calculation error'}`)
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
      subLabel: `${u.categoryName} • Code: ${u.code}`,
      badge: u.categoryName,
      keywords: [u.name, u.code, u.symbol || '', u.categoryName],
    }))
  }, [availablePackagingUoms])

  const calcUomOptions: ComboboxOption[] = useMemo(() => {
    return conversions.map((c) => ({
      value: c.fromUomId,
      label: `${c.fromUomName} (${c.fromUomCode})`,
      subLabel: `1 ${c.fromUomCode} = ${c.conversionFactor} ${baseUomName}`,
      keywords: [c.fromUomName, c.fromUomCode],
    }))
  }, [conversions, baseUomName])

  const selectedUomName =
    allUoms.find((u) => u.id === fromUomId)?.name || 'Packaging Unit'

  return (
    <div className="rounded-lg border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Scale className="h-5 w-5 text-primary" />
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Packaging Unit Conversions
            </h3>
            <p className="text-xs text-muted-foreground">
              Base Stocking Unit: <span className="font-semibold text-foreground">{baseUomName}</span> (Exact Decimal(24, 12))
            </p>
          </div>
        </div>

        {!isAdding && (
          <Button size="sm" variant="outline" onClick={() => setIsAdding(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add Conversion Ratio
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
            Configure Packaging Translation Ratio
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
                Packaging Unit (From) *
              </label>
              <Combobox
                options={uomComboboxOptions}
                value={fromUomId}
                onChange={setFromUomId}
                placeholder="Search packaging unit..."
                searchPlaceholder="Search by name, code, or category..."
                emptyText="No packaging units available."
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">
                Base Quantity Factor (To {baseUomName}) *
              </label>
              <Input
                placeholder="e.g. 24 or 12.5"
                value={factor}
                onChange={(e) => setFactor(e.target.value)}
                className="text-xs font-mono h-9"
                required
              />
            </div>
          </div>

          {fromUomId && factor && (
            <div className="rounded bg-primary/10 border border-primary/20 p-2 text-xs text-primary flex items-center gap-2">
              <ArrowRight className="h-3.5 w-3.5" />
              <span>
                1 {selectedUomName} = <span className="font-mono font-bold">{factor}</span> {baseUomName}
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={handleResetForm}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={addConversionMutation.isPending || !fromUomId || !factor}>
              {addConversionMutation.isPending ? 'Saving...' : 'Save Conversion Rule'}
            </Button>
          </div>
        </form>
      )}

      {/* Conversions Table */}
      {isLoading ? (
        <div className="py-6 text-center text-xs text-muted-foreground">Loading conversions...</div>
      ) : conversions.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
          No multi-tier packaging conversions configured. All inventory transactions will default to{' '}
          <span className="font-semibold text-foreground">{baseUomName}</span>.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-muted/40 font-medium text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5">Packaging Unit</th>
                <th className="px-3 py-2.5">Base Unit</th>
                <th className="px-3 py-2.5">Exact Ratio</th>
                <th className="px-3 py-2.5">Equation</th>
                <th className="px-3 py-2.5 text-right">Action</th>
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
                  <td className="px-3 py-2.5 text-right">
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
              Drift-Free Precision Conversion Checker
            </h4>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            <Input
              placeholder="Quantity (e.g. 10.5)"
              value={calcQty}
              onChange={(e) => setCalcQty(e.target.value)}
              className="font-mono text-xs max-w-[140px] h-9"
            />
            <div className="w-full sm:w-64">
              <Combobox
                options={calcUomOptions}
                value={calcUomId}
                onChange={setCalcUomId}
                placeholder="Select packaging unit..."
                searchPlaceholder="Search configured unit..."
                emptyText="No packaging unit configured."
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCalculate}
              disabled={!calcUomId || !calcQty}
            >
              Calculate
            </Button>

            {calcResult && (
              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-primary rounded bg-primary/10 px-3 py-1.5 border border-primary/20">
                <ArrowRight className="h-3.5 w-3.5" />
                <span>= {calcResult}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

