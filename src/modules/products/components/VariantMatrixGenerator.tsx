import React, { useState, useEffect, useMemo } from 'react'
import { Sparkles, AlertCircle, Plus, Layers, Package, Check, X } from 'lucide-react'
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
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import {
  useAttributes,
  useProductConfiguredAttributes,
  useConfigureProductAttributes,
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
  const { data: allAttributes = [] } = useAttributes()
  const {
    data: configuredAttributes = [],
    isLoading: isConfiguredLoading,
    refetch: refetchConfigured,
  } = useProductConfiguredAttributes(productId)
  const configureMutation = useConfigureProductAttributes()
  const generatePreviewMutation = useGenerateMatrixPreview()
  const bulkCreateMutation = useBulkCreateVariants()

  const [selectedValueIds, setSelectedValueIds] = useState<Set<string>>(new Set())
  const [combinations, setCombinations] = useState<EditableCombination[]>([])
  const [error, setError] = useState<string | null>(null)
  const [selectedAttrToAdd, setSelectedAttrToAdd] = useState('')

  // Pre-select configured values when modal opens or configured attributes load
  useEffect(() => {
    if (open && configuredAttributes.length > 0) {
      const next = new Set<string>()
      configuredAttributes.forEach((ca) => {
        ca.values.forEach((v) => next.add(v.id))
      })
      setSelectedValueIds(next)
    }
  }, [open, configuredAttributes])

  // Reset combinations when dialog opens/closes
  useEffect(() => {
    if (!open) {
      setCombinations([])
      setError(null)
      setSelectedAttrToAdd('')
    }
  }, [open])

  const handleToggleValue = (valueId: string) => {
    const next = new Set(selectedValueIds)
    if (next.has(valueId)) {
      next.delete(valueId)
    } else {
      next.add(valueId)
    }
    setSelectedValueIds(next)
  }

  // Active attributes displayed for this product
  // If product has configured attributes, display those; otherwise display all attributes so user can attach them
  const displayedAttributes = useMemo(() => {
    if (configuredAttributes.length > 0) {
      return configuredAttributes.map((ca) => ({
        id: ca.attributeId,
        code: ca.attributeCode,
        name: ca.attributeName,
        displayType: ca.displayType,
        uomCategoryId: ca.uomCategoryId,
        values: ca.values,
      }))
    }
    return allAttributes.map((a) => ({
      id: a.id,
      code: a.code,
      name: a.name,
      displayType: a.displayType,
      uomCategoryId: a.uomCategoryId,
      values: a.values,
    }))
  }, [configuredAttributes, allAttributes])

  // Remaining attributes that can be attached to this product
  const remainingAttrOptions: ComboboxOption[] = useMemo(() => {
    const currentAttrIds = new Set(displayedAttributes.map((a) => a.id))
    return allAttributes
      .filter((a) => !currentAttrIds.has(a.id))
      .map((a) => ({
        value: a.id,
        label: a.name,
        subLabel: `${a.code} • ${a.displayType}`,
        keywords: [a.name, a.code],
      }))
  }, [allAttributes, displayedAttributes])

  const handleAttachDimension = async (attrId: string) => {
    if (!attrId) return
    const attr = allAttributes.find((a) => a.id === attrId)
    if (!attr) return

    try {
      // Build updated list
      const currentConfig = configuredAttributes.map((ca, idx) => ({
        attributeId: ca.attributeId,
        sortOrder: idx,
        attributeValueIds: ca.values.map((v) => v.id),
      }))

      currentConfig.push({
        attributeId: attr.id,
        sortOrder: currentConfig.length,
        attributeValueIds: attr.values.map((v) => v.id),
      })

      await configureMutation.mutateAsync({
        productId,
        configuredAttributes: currentConfig,
      })

      // Select all new values
      const next = new Set(selectedValueIds)
      attr.values.forEach((v) => next.add(v.id))
      setSelectedValueIds(next)
      setSelectedAttrToAdd('')
      refetchConfigured()
    } catch (err: any) {
      setError(err?.message || 'Failed to attach dimension to product')
    }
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
            Generate permutation matrices for this product based on its configured attribute specifications.
          </DialogDescription>
        </DialogHeader>

        {/* Product Context Banner */}
        <div className="flex flex-wrap items-center gap-4 text-xs bg-muted/40 p-3 rounded-lg border">
          <div className="flex items-center gap-1.5 font-medium">
            <Package className="h-4 w-4 text-primary" />
            <span>Product:</span>
            <span className="font-semibold text-foreground">{productName}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Code: </span>
            <code className="font-mono font-semibold text-foreground">{productCode}</code>
          </div>
          <div>
            <span className="text-muted-foreground">Primary SKU: </span>
            <code className="font-mono font-semibold text-foreground">{primarySku}</code>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1: Attribute Value Selector */}
        <div className="space-y-4 rounded-lg border bg-muted/20 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-foreground">
                Step 1: Choose Attribute Values for {productName}
              </h4>
              <p className="text-xs text-muted-foreground">
                {configuredAttributes.length > 0
                  ? 'Showing dimensions configured for this product. Select values to permute:'
                  : 'Select attributes from catalog to attach to this product:'}
              </p>
            </div>
            <span className="text-xs font-medium text-muted-foreground">
              {selectedValueIds.size} value{selectedValueIds.size === 1 ? '' : 's'} selected
            </span>
          </div>

          {displayedAttributes.length === 0 ? (
            <div className="rounded border border-dashed p-6 text-center text-xs text-muted-foreground">
              No attributes found in catalog. Create dimensions like Size or Color first in the Attribute Catalog.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {displayedAttributes.map((attr) => (
                <div key={attr.id} className="rounded-md border bg-background p-3 shadow-2xs">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold">{attr.name}</span>
                      <span className="text-[11px] font-mono text-muted-foreground">({attr.code})</span>
                    </div>
                    <span className="text-[10px] text-muted-foreground rounded bg-muted px-1.5 py-0.5">
                      {attr.displayType}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {attr.values.map((val) => {
                      const isSelected = selectedValueIds.has(val.id)
                      return (
                        <button
                          key={val.id}
                          type="button"
                          onClick={() => handleToggleValue(val.id)}
                          className={`flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs transition-colors ${
                            isSelected
                              ? 'border-primary bg-primary text-primary-foreground font-medium'
                              : 'border-border bg-card hover:bg-muted text-card-foreground'
                          }`}
                        >
                          {val.colorHex && (
                            <span
                              className="h-2 w-2 rounded-full border border-black/20"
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

          {/* Attach Another Dimension on the fly */}
          {remainingAttrOptions.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center gap-2 pt-2 border-t text-xs">
              <span className="text-muted-foreground whitespace-nowrap">
                Attach another dimension:
              </span>
              <div className="flex-1 w-full max-w-sm">
                <Combobox
                  options={remainingAttrOptions}
                  value={selectedAttrToAdd}
                  onChange={(val) => {
                    setSelectedAttrToAdd(val)
                    if (val) handleAttachDimension(val)
                  }}
                  placeholder="Select dimension to add..."
                  searchPlaceholder="Search catalog..."
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedAttrToAdd || configureMutation.isPending}
                onClick={() => handleAttachDimension(selectedAttrToAdd)}
                className="h-9 text-xs gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                Attach
              </Button>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button
              type="button"
              onClick={handleGeneratePreview}
              disabled={selectedValueIds.size === 0 || generatePreviewMutation.isPending}
            >
              <Sparkles className="mr-1.5 h-4 w-4" />
              {generatePreviewMutation.isPending ? 'Calculating Permutations...' : 'Generate Matrix Combinations'}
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
