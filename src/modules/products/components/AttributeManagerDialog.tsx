import React, { useState, useMemo } from 'react'
import { Plus, Trash2, Edit2, Layers, Search, Scale, AlertCircle } from 'lucide-react'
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
  useCreateAttribute,
  useUpdateAttribute,
  useDeleteAttribute,
} from '../hooks/useProductVariants'
import type { AttributeDisplayType, ProductAttributeDto } from '../types/products.types'

interface AttributeManagerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

interface ValueDraft {
  code: string
  value: string
  valueAr: string
  colorHex: string
}

const UOM_CATEGORY_OPTIONS = [
  { id: 0, label: 'Generic / Non-Measurement (Color, Flavor, Material)' },
  { id: 2, label: 'Mass & Weight (e.g. 250g, 500g, 1kg)' },
  { id: 4, label: 'Liquid & Volume (e.g. 250ml, 500ml, 1L)' },
  { id: 1, label: 'Item Discrete Count (e.g. 6-Pack, 12-Pack, Box)' },
  { id: 3, label: 'Length & Dimensions (e.g. 50cm, 1m, 2m)' },
]

export function AttributeManagerDialog({ open, onOpenChange }: AttributeManagerDialogProps) {
  const { data: attributes = [], isLoading } = useAttributes()
  const createAttributeMutation = useCreateAttribute()
  const updateAttributeMutation = useUpdateAttribute()
  const deleteAttributeMutation = useDeleteAttribute()

  const [search, setSearch] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [nameAr, setNameAr] = useState('')
  const [displayType, setDisplayType] = useState<AttributeDisplayType>('BUTTON_GROUP')
  const [uomCategoryId, setUomCategoryId] = useState<number>(0)
  const [values, setValues] = useState<ValueDraft[]>([
    { code: '', value: '', valueAr: '', colorHex: '#3B82F6' },
  ])
  const [error, setError] = useState<string | null>(null)

  const handleAddValue = () => {
    setValues([...values, { code: '', value: '', valueAr: '', colorHex: '#10B981' }])
  }

  const handleRemoveValue = (index: number) => {
    if (values.length <= 1) return
    setValues(values.filter((_, i) => i !== index))
  }

  const handleValueChange = (index: number, field: keyof ValueDraft, val: string) => {
    const updated = [...values]
    updated[index] = { ...updated[index], [field]: val }
    setValues(updated)
  }

  const handleResetForm = () => {
    setCode('')
    setName('')
    setNameAr('')
    setDisplayType('BUTTON_GROUP')
    setUomCategoryId(0)
    setValues([{ code: '', value: '', valueAr: '', colorHex: '#3B82F6' }])
    setError(null)
    setIsAdding(false)
    setEditingId(null)
  }

  const handleStartEdit = (attr: ProductAttributeDto) => {
    setEditingId(attr.id)
    setCode(attr.code)
    setName(attr.name)
    setNameAr(attr.nameAr || '')
    setDisplayType(attr.displayType)
    setUomCategoryId(attr.uomCategoryId || 0)
    setValues(
      attr.values.length > 0
        ? attr.values.map((v) => ({
            code: v.code,
            value: v.value,
            valueAr: v.valueAr || '',
            colorHex: v.colorHex || '#3B82F6',
          }))
        : [{ code: '', value: '', valueAr: '', colorHex: '#3B82F6' }]
    )
    setError(null)
    setIsAdding(true)
  }

  const handleDelete = async (attr: ProductAttributeDto) => {
    if (!confirm(`Are you sure you want to delete attribute '${attr.name}'?`)) return
    try {
      await deleteAttributeMutation.mutateAsync({ id: attr.id })
    } catch (err: any) {
      alert(err?.message || 'Failed to delete attribute')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!code.trim() || !name.trim()) {
      setError('Attribute code and name are required')
      return
    }

    const validValues = values.filter((v) => v.code.trim() && v.value.trim())
    if (validValues.length === 0) {
      setError('At least one attribute value with code and name is required')
      return
    }

    try {
      if (editingId) {
        await updateAttributeMutation.mutateAsync({
          id: editingId,
          name: name.trim(),
          nameAr: nameAr.trim() || null,
          displayType,
          uomCategoryId: uomCategoryId > 0 ? uomCategoryId : null,
          values: validValues.map((v, i) => ({
            code: v.code.trim().toUpperCase(),
            value: v.value.trim(),
            valueAr: v.valueAr.trim() || null,
            colorHex: displayType === 'COLOR_SWATCH' ? v.colorHex : null,
            sortOrder: i,
          })),
        })
      } else {
        await createAttributeMutation.mutateAsync({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          nameAr: nameAr.trim() || null,
          displayType,
          uomCategoryId: uomCategoryId > 0 ? uomCategoryId : null,
          values: validValues.map((v, i) => ({
            code: v.code.trim().toUpperCase(),
            value: v.value.trim(),
            valueAr: v.valueAr.trim() || null,
            colorHex: displayType === 'COLOR_SWATCH' ? v.colorHex : null,
            sortOrder: i,
          })),
        })
      }
      handleResetForm()
    } catch (err: any) {
      setError(err?.message || 'Failed to save attribute')
    }
  }

  const filteredAttributes = useMemo(() => {
    if (!search.trim()) return attributes
    const q = search.toLowerCase()
    return attributes.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.code.toLowerCase().includes(q) ||
        (a.nameAr && a.nameAr.toLowerCase().includes(q))
    )
  }, [attributes, search])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            Product Attribute Catalog
          </DialogTitle>
          <DialogDescription>
            Manage variation dimensions (Size, Color, Flavor, Material) with optional UOM category consistency.
          </DialogDescription>
        </DialogHeader>

        {!isAdding ? (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search catalog attributes..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {attributes.length} defined attribute{attributes.length === 1 ? '' : 's'}
                </span>
                <Button size="sm" onClick={() => setIsAdding(true)}>
                  <Plus className="mr-1 h-4 w-4" />
                  New Attribute
                </Button>
              </div>
            </div>

            {isLoading ? (
              <div className="py-8 text-center text-sm text-muted-foreground">Loading attributes...</div>
            ) : filteredAttributes.length === 0 ? (
              <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                No attributes found. Click "New Attribute" to create your first variation dimension.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAttributes.map((attr) => (
                  <div key={attr.id} className="rounded-lg border p-4 shadow-xs hover:border-muted-foreground/30 transition-colors">
                    <div className="flex items-center justify-between pb-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">{attr.name}</span>
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                            {attr.code}
                          </span>
                          {attr.uomCategoryName && (
                            <span className="inline-flex items-center gap-1 rounded bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-600">
                              <Scale className="h-3 w-3" />
                              {attr.uomCategoryName}
                            </span>
                          )}
                        </div>
                        {attr.nameAr && <p className="text-xs text-muted-foreground mt-0.5" dir="rtl">{attr.nameAr}</p>}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                          {attr.displayType}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleStartEdit(attr)}
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(attr)}
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {attr.values.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-xs"
                        >
                          {v.colorHex && (
                            <span
                              className="h-3 w-3 rounded-full border border-black/10"
                              style={{ backgroundColor: v.colorHex }}
                            />
                          )}
                          <span className="font-medium">{v.value}</span>
                          <span className="text-muted-foreground font-mono">({v.code})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="attr-code" className="text-xs font-semibold text-muted-foreground">
                  Attribute Code *
                </label>
                <Input
                  id="attr-code"
                  placeholder="e.g. SIZE, COLOR, FLAVOR"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  disabled={Boolean(editingId)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="attr-name" className="text-xs font-semibold text-muted-foreground">
                  Attribute Name (English) *
                </label>
                <Input
                  id="attr-name"
                  placeholder="e.g. Size, Color, Flavor"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="attr-name-ar" className="text-xs font-semibold text-muted-foreground">
                  Name (Arabic)
                </label>
                <Input
                  id="attr-name-ar"
                  placeholder="e.g. المقاس, اللون"
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  dir="rtl"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="attr-type" className="text-xs font-semibold text-muted-foreground">
                  Display Type *
                </label>
                <select
                  id="attr-type"
                  value={displayType}
                  onChange={(e) => setDisplayType(e.target.value as AttributeDisplayType)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="BUTTON_GROUP">Button Group</option>
                  <option value="COLOR_SWATCH">Color Swatch</option>
                  <option value="SELECT">Dropdown Select</option>
                  <option value="RADIO">Radio Pills</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="attr-uom-cat" className="text-xs font-semibold text-muted-foreground">
                  UOM Category Alignment
                </label>
                <select
                  id="attr-uom-cat"
                  value={uomCategoryId}
                  onChange={(e) => setUomCategoryId(Number(e.target.value))}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {UOM_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="border-t pt-4">
              <div className="flex items-center justify-between pb-2">
                <div>
                  <span className="text-xs font-semibold text-foreground">Allowable Dimension Values *</span>
                  <p className="text-[11px] text-muted-foreground">
                    Define predefined values. If linked to UOM, specify standard unit measurements.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={handleAddValue}>
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add Value
                </Button>
              </div>

              <div className="space-y-2">
                {values.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Input
                      placeholder="Code (e.g. S, 250G)"
                      className="w-28 font-mono uppercase text-xs h-9"
                      value={val.code}
                      onChange={(e) => handleValueChange(idx, 'code', e.target.value.toUpperCase())}
                      required
                    />
                    <Input
                      placeholder="Display Label (e.g. Small, 250g)"
                      className="flex-1 text-xs h-9"
                      value={val.value}
                      onChange={(e) => handleValueChange(idx, 'value', e.target.value)}
                      required
                    />
                    <Input
                      placeholder="Arabic (optional)"
                      className="w-36 text-xs h-9"
                      value={val.valueAr}
                      onChange={(e) => handleValueChange(idx, 'valueAr', e.target.value)}
                      dir="rtl"
                    />
                    {displayType === 'COLOR_SWATCH' && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={val.colorHex}
                          onChange={(e) => handleValueChange(idx, 'colorHex', e.target.value)}
                          className="h-9 w-9 cursor-pointer rounded border p-0.5"
                        />
                        <Input
                          placeholder="#000000"
                          className="w-24 font-mono uppercase text-xs h-9"
                          value={val.colorHex}
                          onChange={(e) => handleValueChange(idx, 'colorHex', e.target.value)}
                        />
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={values.length <= 1}
                      onClick={() => handleRemoveValue(idx)}
                      className="text-muted-foreground hover:text-destructive h-9 w-9"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter className="pt-4 border-t">
              <Button type="button" variant="outline" onClick={handleResetForm}>
                Back to Catalog
              </Button>
              <Button
                type="submit"
                disabled={createAttributeMutation.isPending || updateAttributeMutation.isPending}
              >
                {createAttributeMutation.isPending || updateAttributeMutation.isPending
                  ? 'Saving...'
                  : editingId
                  ? 'Update Attribute'
                  : 'Save Attribute'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
