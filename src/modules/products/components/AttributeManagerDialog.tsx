import React, { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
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

const UOM_CATEGORY_IDS = [0, 2, 4, 1, 3]

export function AttributeManagerDialog({ open, onOpenChange }: AttributeManagerDialogProps) {
  const { t } = useTranslation()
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
    if (!confirm(t('products.attributeManager.confirmDelete', { name: attr.name }))) return
    try {
      await deleteAttributeMutation.mutateAsync({ id: attr.id })
    } catch (err: any) {
      alert(err?.message || t('products.attributeManager.errDelete'))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!code.trim() || !name.trim()) {
      setError(t('products.attributeManager.errCodeNameRequired'))
      return
    }

    const validValues = values.filter((v) => v.code.trim() && v.value.trim())
    if (validValues.length === 0) {
      setError(t('products.attributeManager.errMinOneValue'))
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
      setError(err?.message || t('products.attributeManager.errSave'))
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
            {t('products.attributeManager.title')}
          </DialogTitle>
          <DialogDescription>
            {t('products.attributeManager.description')}
          </DialogDescription>
        </DialogHeader>

        {!isAdding ? (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t('products.attributeManager.searchPlaceholder')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="ps-9 h-9 text-xs"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {t(
                    attributes.length === 1
                      ? 'products.attributeManager.definedCountOne'
                      : 'products.attributeManager.definedCountOther',
                    { count: attributes.length }
                  )}
                </span>
                <Button size="sm" onClick={() => setIsAdding(true)}>
                  <Plus className="me-1 h-4 w-4" />
                  {t('products.attributeManager.newAttribute')}
                </Button>
              </div>
            </div>

            {isLoading ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                {t('products.attributeManager.loading')}
              </div>
            ) : filteredAttributes.length === 0 ? (
              <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                {t('products.attributeManager.empty')}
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
                          {t(`products.attributeManager.displayTypes.${attr.displayType}`, {
                            defaultValue: attr.displayType,
                          })}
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
                  {t('products.attributeManager.codeRequired')}
                </label>
                <Input
                  id="attr-code"
                  placeholder={t('products.attributeManager.codePlaceholder')}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  disabled={Boolean(editingId)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="attr-name" className="text-xs font-semibold text-muted-foreground">
                  {t('products.attributeManager.nameEnRequired')}
                </label>
                <Input
                  id="attr-name"
                  placeholder={t('products.attributeManager.nameEnPlaceholder')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="attr-name-ar" className="text-xs font-semibold text-muted-foreground">
                  {t('products.attributeManager.nameArLabel')}
                </label>
                <Input
                  id="attr-name-ar"
                  placeholder={t('products.attributeManager.nameArPlaceholder')}
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  dir="rtl"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="attr-type" className="text-xs font-semibold text-muted-foreground">
                  {t('products.attributeManager.displayTypeRequired')}
                </label>
                <select
                  id="attr-type"
                  value={displayType}
                  onChange={(e) => setDisplayType(e.target.value as AttributeDisplayType)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="BUTTON_GROUP">{t('products.attributeManager.displayTypes.BUTTON_GROUP')}</option>
                  <option value="COLOR_SWATCH">{t('products.attributeManager.displayTypes.COLOR_SWATCH')}</option>
                  <option value="SELECT">{t('products.attributeManager.displayTypes.SELECT')}</option>
                  <option value="RADIO">{t('products.attributeManager.displayTypes.RADIO')}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="attr-uom-cat" className="text-xs font-semibold text-muted-foreground">
                  {t('products.attributeManager.uomAlignmentLabel')}
                </label>
                <select
                  id="attr-uom-cat"
                  value={uomCategoryId}
                  onChange={(e) => setUomCategoryId(Number(e.target.value))}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {UOM_CATEGORY_IDS.map((id) => (
                    <option key={id} value={id}>
                      {t(`products.attributeManager.uomCategories.${id}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="border-t pt-4">
              <div className="flex items-center justify-between pb-2">
                <div>
                  <span className="text-xs font-semibold text-foreground">
                    {t('products.attributeManager.allowableValues')}
                  </span>
                  <p className="text-[11px] text-muted-foreground">
                    {t('products.attributeManager.allowableValuesHint')}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={handleAddValue}>
                  <Plus className="me-1 h-3.5 w-3.5" />
                  {t('products.attributeManager.addValue')}
                </Button>
              </div>

              <div className="space-y-2">
                {values.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Input
                      placeholder={t('products.attributeManager.valCodePlaceholder')}
                      className="w-28 font-mono uppercase text-xs h-9"
                      value={val.code}
                      onChange={(e) => handleValueChange(idx, 'code', e.target.value.toUpperCase())}
                      required
                    />
                    <Input
                      placeholder={t('products.attributeManager.valLabelPlaceholder')}
                      className="flex-1 text-xs h-9"
                      value={val.value}
                      onChange={(e) => handleValueChange(idx, 'value', e.target.value)}
                      required
                    />
                    <Input
                      placeholder={t('products.attributeManager.valArPlaceholder')}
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
                {t('products.attributeManager.backToCatalog')}
              </Button>
              <Button
                type="submit"
                disabled={createAttributeMutation.isPending || updateAttributeMutation.isPending}
              >
                {createAttributeMutation.isPending || updateAttributeMutation.isPending
                  ? t('products.common.saving')
                  : editingId
                  ? t('products.attributeManager.updateBtn')
                  : t('products.attributeManager.saveBtn')}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
