import React, { useState } from 'react'
import { Sparkles, AlertCircle } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  useAttributes,
  useGenerateMatrixPreview,
  useBulkCreateVariants,
} from '../hooks/useProductVariants'
import type { MatrixCombinationPreviewDto } from '../types/products.types'

interface VariantMatrixGeneratorProps {
  productId: string
  productCode: string
  productName: string
  primarySku: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onVariantsCreated: () => void
}

interface EditableCombination extends MatrixCombinationPreviewDto {
  selected: boolean
}

export function VariantMatrixGenerator({
  productId,
  productCode,
  productName,
  primarySku,
  open,
  onOpenChange,
  onVariantsCreated,
}: VariantMatrixGeneratorProps) {
  const { data: attributes = [] } = useAttributes()
  const generatePreviewMutation = useGenerateMatrixPreview()
  const bulkCreateMutation = useBulkCreateVariants()

  const [selectedValueIds, setSelectedValueIds] = useState<Set<string>>(new Set())
  const [combinations, setCombinations] = useState<EditableCombination[]>([])
  const [error, setError] = useState<string | null>(null)

  const handleToggleValue = (valueId: string) => {
    const next = new Set(selectedValueIds)
    if (next.has(valueId)) {
      next.delete(valueId)
    } else {
      next.add(valueId)
    }
    setSelectedValueIds(next)
  }

  const handleGeneratePreview = async () => {
    setError(null)
    if (selectedValueIds.size === 0) {
      setError('Please select at least one attribute value to generate combinations')
      return
    }

    try {
      const results = await generatePreviewMutation.mutateAsync({
        productId,
        selectedAttributeValueIds: Array.from(selectedValueIds),
      })
      if (results.length === 0) {
        setError('All combinations for the selected values already exist for this product')
      }
      setCombinations(results.map((r) => ({ ...r, selected: true })))
    } catch (err: any) {
      setError(err?.message || 'Failed to generate preview combinations')
    }
  }

  const handleToggleAllCombinations = (selectAll: boolean) => {
    setCombinations(combinations.map((c) => ({ ...c, selected: selectAll })))
  }

  const handleCombinationChange = (
    index: number,
    field: 'variantCode' | 'variantName' | 'suggestedSku',
    val: string
  ) => {
    const next = [...combinations]
    next[index] = { ...next[index], [field]: val }
    setCombinations(next)
  }

  const handleSaveVariants = async () => {
    setError(null)
    const toCreate = combinations.filter((c) => c.selected)
    if (toCreate.length === 0) {
      setError('Please select at least one combination to generate')
      return
    }

    try {
      await bulkCreateMutation.mutateAsync({
        productId,
        variants: toCreate.map((c) => ({
          variantCode: c.variantCode.trim().toUpperCase(),
          variantName: c.variantName.trim(),
          sku: c.suggestedSku.trim().toUpperCase(),
          attributeValueIds: c.attributeValueIds,
        })),
      })
      onVariantsCreated()
      onOpenChange(false)
    } catch (err: any) {
      setError(err?.message || 'Failed to persist variants')
    }
  }

  const selectedCount = combinations.filter((c) => c.selected).length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Cartesian Variant Matrix Generator
          </DialogTitle>
          <DialogDescription>
            Select attribute values to generate full permutation matrices with automatic SKU suggestion.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1: Attribute Value Selector */}
        <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-foreground">
              Step 1: Choose Attribute Values
            </h4>
            <span className="text-xs text-muted-foreground">
              {selectedValueIds.size} value{selectedValueIds.size === 1 ? '' : 's'} selected
            </span>
          </div>

          {attributes.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              No attributes defined yet. Create attributes like Size or Color first in the Attribute Catalog.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {attributes.map((attr) => (
                <div key={attr.id} className="rounded-md border bg-background p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium">{attr.name}</span>
                    <span className="text-xs font-mono text-muted-foreground">({attr.code})</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {attr.values.map((val) => {
                      const isSelected = selectedValueIds.has(val.id)
                      return (
                        <button
                          key={val.id}
                          type="button"
                          onClick={() => handleToggleValue(val.id)}
                          className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors ${
                            isSelected
                              ? 'border-primary bg-primary text-primary-foreground font-medium'
                              : 'border-border bg-card hover:bg-muted text-card-foreground'
                          }`}
                        >
                          {val.colorHex && (
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: val.colorHex }}
                            />
                          )}
                          <span>{val.value}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button
              type="button"
              onClick={handleGeneratePreview}
              disabled={selectedValueIds.size === 0 || generatePreviewMutation.isPending}
            >
              <Sparkles className="mr-1.5 h-4 w-4" />
              {generatePreviewMutation.isPending ? 'Calculating...' : 'Generate Matrix Combinations'}
            </Button>
          </div>
        </div>

        {/* Step 2: Permutation Preview & Customization */}
        {combinations.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold">
                  Step 2: Review & Customise Permutations ({combinations.length} total)
                </h4>
                <p className="text-xs text-muted-foreground">
                  Adjust codes or SKUs before batch creation.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleToggleAllCombinations(true)}
                >
                  Select All
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleToggleAllCombinations(false)}
                >
                  Deselect All
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/50 font-medium text-muted-foreground">
                  <tr>
                    <th className="w-10 px-3 py-2 text-center">Use</th>
                    <th className="px-3 py-2">Attributes</th>
                    <th className="px-3 py-2">Variant Name</th>
                    <th className="px-3 py-2">Variant Code</th>
                    <th className="px-3 py-2">SKU</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {combinations.map((combo, idx) => (
                    <tr
                      key={idx}
                      className={combo.selected ? 'bg-background' : 'bg-muted/20 opacity-60'}
                    >
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                          checked={combo.selected}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                            const next = [...combinations]
                            next[idx] = { ...next[idx], selected: e.target.checked }
                            setCombinations(next)
                          }}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {combo.attributesSummary.map((a, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs"
                            >
                              {a.colorHex && (
                                <span
                                  className="h-2 w-2 rounded-full border border-black/10"
                                  style={{ backgroundColor: a.colorHex }}
                                />
                              )}
                              <span>{a.value}</span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          className="h-7 text-xs"
                          value={combo.variantName}
                          onChange={(e) => handleCombinationChange(idx, 'variantName', e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          className="h-7 font-mono text-xs uppercase"
                          value={combo.variantCode}
                          onChange={(e) =>
                            handleCombinationChange(idx, 'variantCode', e.target.value.toUpperCase())
                          }
                        />
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          className="h-7 font-mono text-xs uppercase"
                          value={combo.suggestedSku}
                          onChange={(e) =>
                            handleCombinationChange(idx, 'suggestedSku', e.target.value.toUpperCase())
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <DialogFooter className="pt-4 border-t">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={selectedCount === 0 || bulkCreateMutation.isPending}
            onClick={handleSaveVariants}
          >
            {bulkCreateMutation.isPending
              ? 'Creating Variants...'
              : `Create ${selectedCount} Variant${selectedCount === 1 ? '' : 's'}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
