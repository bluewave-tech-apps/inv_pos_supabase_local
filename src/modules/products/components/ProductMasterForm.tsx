import React, { useState, useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Package,
  Layers,
  Save,
  ArrowLeft,
  AlertCircle,
  Thermometer,
  ShieldAlert,
  Calendar,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import {
  CreateProductInputSchema,
  type CreateProductInput,
} from '../schemas/product.schema'
import { useCreateProduct, useUpdateProduct } from '../hooks/useProducts'
import { useCategoryTree } from '../hooks/useProductCategories'
import { useBrands } from '../hooks/useBrands'
import type { ProductDetailDto } from '../types/products.types'

interface ProductMasterFormProps {
  initialData?: ProductDetailDto
  isEdit?: boolean
}

export function ProductMasterForm({ initialData, isEdit = false }: ProductMasterFormProps) {
  const navigate = useNavigate()
  const createMutation = useCreateProduct()
  const updateMutation = useUpdateProduct()

  const { data: categoryTree = [] } = useCategoryTree()
  const { data: brands = [] } = useBrands()

  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateProductInput>({
    resolver: zodResolver(CreateProductInputSchema),
    defaultValues: initialData
      ? {
          productCode: initialData.productCode,
          name: initialData.name,
          nameAr: initialData.nameAr || '',
          description: initialData.description || '',
          categoryId: initialData.categoryId,
          brandId: initialData.brandId || '',
          productType: initialData.productType,
          hasVariants: initialData.hasVariants,
          baseUomId: initialData.baseUomId,
          defaultTaxId: initialData.defaultTaxId || '',
          storageConditionId: initialData.storageConditionId || undefined,
          isFragile: initialData.isFragile,
          requiresRefrigeration: initialData.requiresRefrigeration,
          minStorageTemp: initialData.minStorageTemp ?? undefined,
          maxStorageTemp: initialData.maxStorageTemp ?? undefined,
          trackExpiration: initialData.trackExpiration,
          trackBatchLot: initialData.trackBatchLot,
          trackSerialNumber: initialData.trackSerialNumber,
          primarySku: initialData.primarySku,
          imageUrl: initialData.imageUrl || '',
          galleryUrls: initialData.galleryUrls || [],
        }
      : {
          productCode: '',
          name: '',
          nameAr: '',
          description: '',
          categoryId: '',
          brandId: '',
          productType: 'STOCKABLE',
          hasVariants: false,
          baseUomId: '1',
          defaultTaxId: '',
          isFragile: false,
          requiresRefrigeration: false,
          trackExpiration: false,
          trackBatchLot: false,
          trackSerialNumber: false,
          primarySku: '',
          imageUrl: '',
          galleryUrls: [],
        },
  })

  const watchProductCode = watch('productCode')
  const watchHasVariants = watch('hasVariants')
  const watchRequiresRefrig = watch('requiresRefrigeration')

  // Suggest default primary SKU from product code if empty
  const handleSuggestSku = () => {
    if (watchProductCode && !watch('primarySku')) {
      setValue('primarySku', `SKU-${watchProductCode.toUpperCase()}`)
    }
  }

  // Flatten categories for select dropdown
  const flattenCategories = (
    nodes: typeof categoryTree,
    depth = 0
  ): { id: string; name: string }[] => {
    let list: { id: string; name: string }[] = []
    nodes.forEach((node) => {
      list.push({
        id: node.id,
        name: `${'—'.repeat(depth)} ${node.name}`,
      })
      if (node.children && node.children.length > 0) {
        list = list.concat(flattenCategories(node.children, depth + 1))
      }
    })
    return list
  }

  const categoryOptions = flattenCategories(categoryTree)

  const onSubmit = async (data: CreateProductInput) => {
    setFormError(null)
    try {
      if (isEdit && initialData) {
        const updated = await updateMutation.mutateAsync({
          id: initialData.id,
          ...data,
        })
        navigate({ to: `/products/${updated.id}` })
      } else {
        const created = await createMutation.mutateAsync(data)
        navigate({ to: `/products/${created.id}` })
      }
    } catch (err: any) {
      setFormError(err.message || 'An error occurred while saving product')
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-4 flex-wrap border-b pb-4">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => navigate({ to: '/products' })}
            className="h-9 w-9 p-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              {isEdit ? `Edit Product: ${initialData?.name}` : 'New Product Master Record'}
            </h1>
            <p className="text-xs text-muted-foreground">
              Define authoritative catalog specifications, taxonomy, and SKU identification
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate({ to: '/products' })}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting || createMutation.isPending || updateMutation.isPending}
            className="gap-2"
          >
            <Save className="h-4 w-4" />
            {isEdit ? 'Save Changes' : 'Create Product Master'}
          </Button>
        </div>
      </div>

      {formError && (
        <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive flex items-center gap-3">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <div className="text-sm font-medium">{formError}</div>
        </div>
      )}

      {/* Primary Specifications */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
              <Package className="h-4 w-4 text-primary" />
              General Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Product Code *
                </label>
                <Input
                  {...register('productCode')}
                  onBlur={handleSuggestSku}
                  placeholder="e.g. PRD-ESP-101"
                  className={errors.productCode ? 'border-destructive' : ''}
                />
                {errors.productCode && (
                  <p className="text-xs text-destructive">{errors.productCode.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Primary SKU *
                  </label>
                  <button
                    type="button"
                    onClick={handleSuggestSku}
                    className="text-[11px] text-primary hover:underline flex items-center gap-1"
                  >
                    <Sparkles className="h-3 w-3" />
                    Auto-fill
                  </button>
                </div>
                <Input
                  {...register('primarySku')}
                  placeholder="e.g. SKU-ESP-101"
                  className={errors.primarySku ? 'border-destructive' : ''}
                />
                {errors.primarySku && (
                  <p className="text-xs text-destructive">{errors.primarySku.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Name (English) *
                </label>
                <Input
                  {...register('name')}
                  placeholder="e.g. Espresso Beans 1kg"
                  className={errors.name ? 'border-destructive' : ''}
                />
                {errors.name && (
                  <p className="text-xs text-destructive">{errors.name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Name (Arabic)
                </label>
                <Input
                  {...register('nameAr')}
                  dir="rtl"
                  placeholder="حبوب إسبريسو 1 كجم"
                  className={errors.nameAr ? 'border-destructive' : ''}
                />
                {errors.nameAr && (
                  <p className="text-xs text-destructive">{errors.nameAr.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Description</label>
              <textarea
                {...register('description')}
                rows={3}
                placeholder="Product description and catalog specifications..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </Card>

          {/* Classification & Inventory Units */}
          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              Classification & Measurement
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Category *
                </label>
                <select
                  {...register('categoryId')}
                  className={`w-full rounded-md border bg-background px-3 py-2 text-sm ${
                    errors.categoryId ? 'border-destructive' : 'border-input'
                  }`}
                >
                  <option value="">Select Category...</option>
                  {categoryOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {errors.categoryId && (
                  <p className="text-xs text-destructive">{errors.categoryId.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Brand</label>
                <select
                  {...register('brandId')}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">No Brand (Generic)</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Product Type *
                </label>
                <select
                  {...register('productType')}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="STOCKABLE">Stockable Physical Item</option>
                  <option value="CONSUMABLE">Consumable Supply</option>
                  <option value="SERVICE">Intangible Service</option>
                  <option value="DIGITAL">Digital Item / License</option>
                  <option value="BUNDLE">Commercial Bundle</option>
                  <option value="KIT">Assembled Kit (BOM)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Base Unit of Measure (UOM) *
                </label>
                <Input
                  {...register('baseUomId')}
                  placeholder="Base UOM ID (e.g. 1 for Piece)"
                  className={errors.baseUomId ? 'border-destructive' : ''}
                />
                <p className="text-[11px] text-muted-foreground">
                  The primary stocking and inventory ledger accounting unit
                </p>
                {errors.baseUomId && (
                  <p className="text-xs text-destructive">{errors.baseUomId.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  Default Tax Rate ID
                </label>
                <Input
                  {...register('defaultTaxId')}
                  placeholder="Tax ID (e.g. 1 for Standard 15% VAT)"
                />
                <p className="text-[11px] text-muted-foreground">
                  Default VAT rate inherited by orders unless overridden on variant
                </p>
              </div>
            </div>

            <div className="pt-2 border-t flex items-center justify-between">
              <div>
                <span className="text-sm font-medium">Configurable Multi-Dimensional Variants</span>
                <p className="text-xs text-muted-foreground">
                  Enable if this item has multiple options (e.g. Size, Color, Flavor)
                </p>
              </div>
              <input
                type="checkbox"
                id="hasVariants"
                {...register('hasVariants')}
                className="h-5 w-5 rounded border-gray-300 text-primary"
              />
            </div>
          </Card>
        </div>

        {/* Sidebar Cards: Storage Compliance & Tracking */}
        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
              <Thermometer className="h-4 w-4 text-primary" />
              Storage & Handling
            </h2>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="requiresRefrigeration"
                  {...register('requiresRefrigeration')}
                  className="h-4 w-4 rounded border-gray-300 text-primary"
                />
                <label htmlFor="requiresRefrigeration" className="text-sm">
                  Cold Chain / Refrigerated
                </label>
              </div>

              {watchRequiresRefrig && (
                <div className="grid grid-cols-2 gap-2 pt-1 pl-6">
                  <div>
                    <label className="text-[11px] text-muted-foreground">Min Temp (°C)</label>
                    <Input
                      type="number"
                      step="0.5"
                      {...register('minStorageTemp', { valueAsNumber: true })}
                      placeholder="e.g. 2"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Max Temp (°C)</label>
                    <Input
                      type="number"
                      step="0.5"
                      {...register('maxStorageTemp', { valueAsNumber: true })}
                      placeholder="e.g. 8"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isFragile"
                  {...register('isFragile')}
                  className="h-4 w-4 rounded border-gray-300 text-primary"
                />
                <label htmlFor="isFragile" className="text-sm">
                  Fragile / Careful Handling
                </label>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" />
              Traceability & Serial Tracking
            </h2>

            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="trackExpiration"
                  {...register('trackExpiration')}
                  className="h-4 w-4 rounded border-gray-300 text-primary"
                />
                <label htmlFor="trackExpiration">Track Expiration Dates</label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="trackBatchLot"
                  {...register('trackBatchLot')}
                  className="h-4 w-4 rounded border-gray-300 text-primary"
                />
                <label htmlFor="trackBatchLot">Track Batch / Lot Numbers</label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="trackSerialNumber"
                  {...register('trackSerialNumber')}
                  className="h-4 w-4 rounded border-gray-300 text-primary"
                />
                <label htmlFor="trackSerialNumber">Track Serial Numbers</label>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">
              Media & Photography
            </h2>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">Image URL</label>
              <Input
                {...register('imageUrl')}
                placeholder="https://example.com/photo.jpg"
              />
            </div>
          </Card>
        </div>
      </div>
    </form>
  )
}

