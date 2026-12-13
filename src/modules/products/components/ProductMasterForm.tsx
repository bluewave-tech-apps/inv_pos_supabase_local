import React, { useState, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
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
  ExternalLink,
  Plus,
  Trash2,
  Scale,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import {
  CreateProductInputSchema,
  type CreateProductInput,
} from '../schemas/product.schema'
import { useCreateProduct, useUpdateProduct, productKeys } from '../hooks/useProducts'
import { fileToBase64, productImageKeys, useProductImages } from '../hooks/useProductImages'
import { uploadProductImageServerFn } from '../api/product-images.server'
import { type AllowedProductImageMime } from '../schemas/product-image.schema'
import { ProductImageManager, type StagedProductImage } from './ProductImageManager'
import { useCategoryTree } from '../hooks/useProductCategories'
import { useBrands } from '../hooks/useBrands'
import { useAttributes, useCreateAttribute, useUpdateAttribute } from '../hooks/useProductVariants'
import { AttributeManagerDialog } from './AttributeManagerDialog'
import { useUnitsOfMeasure } from '@/modules/units/hooks/useUnitsOfMeasure'
import { useTaxes } from '@/modules/finance/hooks/useTaxes'
import { MinimumSellingPriceCard } from '@/modules/pricing/components/MinimumSellingPriceCard'
import { ProductTaxAssignmentPanel } from '@/modules/taxes/components/blocks/ProductTaxAssignmentPanel'
import type { ProductDetailDto, AttributeDisplayType, ProductAttributeDto } from '../types/products.types'

interface ProductMasterFormProps {
  initialData?: ProductDetailDto
  isEdit?: boolean
}

export function ProductMasterForm({ initialData, isEdit = false }: ProductMasterFormProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const createMutation = useCreateProduct()
  const updateMutation = useUpdateProduct()
  const updateAttributeMutation = useUpdateAttribute()
  const { data: liveEditImages } = useProductImages(
    isEdit ? initialData?.id : undefined
  )

  const { data: categoryTree = [] } = useCategoryTree()
  const { data: brands = [] } = useBrands()
  const { data: units = [], isLoading: isUnitsLoading } = useUnitsOfMeasure()
  const { data: taxes = [], isLoading: isTaxesLoading } = useTaxes()
  const { data: catalogAttributes = [] } = useAttributes()

  const [formError, setFormError] = useState<string | null>(null)
  const [stagedImages, setStagedImages] = useState<StagedProductImage[]>([])
  const [isUploadingStaged, setIsUploadingStaged] = useState(false)
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null)
  const [isCatalogDialogOpen, setIsCatalogDialogOpen] = useState(false)
  const [selectedAttrToAdd, setSelectedAttrToAdd] = useState('')
  const [customValueInput, setCustomValueInput] = useState<{
    [attrId: string]: { code: string; value: string }
  }>({})

  interface LocalConfiguredAttribute {
    attributeId: string
    attributeName: string
    attributeCode: string
    displayType: AttributeDisplayType
    uomCategoryId?: number | null
    values: {
      id: string
      code: string
      value: string
      colorHex?: string | null
      selected: boolean
    }[]
  }

  const [configuredAttrs, setConfiguredAttrs] = useState<LocalConfiguredAttribute[]>(() => {
    if (initialData?.configuredAttributes && initialData.configuredAttributes.length > 0) {
      return initialData.configuredAttributes.map((pca) => ({
        attributeId: pca.attributeId,
        attributeName: pca.attributeName,
        attributeCode: pca.attributeCode,
        displayType: pca.displayType,
        uomCategoryId: pca.uomCategoryId,
        values: pca.values.map((v) => ({
          id: v.id,
          code: v.code,
          value: v.value,
          colorHex: v.colorHex,
          selected: true,
        })),
      }))
    }
    return []
  })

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
  const watchCategoryId = watch('categoryId')
  const watchBrandId = watch('brandId')
  const watchBaseUomId = watch('baseUomId')
  const watchDefaultTaxId = watch('defaultTaxId')

  // Register fields controlled by Combobox
  useEffect(() => {
    register('categoryId')
    register('brandId')
    register('baseUomId')
    register('defaultTaxId')
  }, [register])

  // Suggest default primary SKU from product code if empty
  const handleSuggestSku = () => {
    if (watchProductCode && !watch('primarySku')) {
      setValue('primarySku', `SKU-${watchProductCode.toUpperCase()}`)
    }
  }

  // Flatten categories with breadcrumbs and hierarchy for combobox
  const flattenCategories = (
    nodes: typeof categoryTree,
    depth = 0,
    parentPath = ''
  ): ComboboxOption[] => {
    let list: ComboboxOption[] = []
    nodes.forEach((node) => {
      const currentPath = parentPath ? `${parentPath} > ${node.name}` : node.name
      list.push({
        value: node.id,
        label: `${'— '.repeat(depth)}${node.name}`,
        subLabel: depth > 0 ? currentPath : undefined,
        badge: node.code || undefined,
        keywords: [node.name, node.code || '', currentPath].filter(Boolean),
      })
      if (node.children && node.children.length > 0) {
        list = list.concat(flattenCategories(node.children, depth + 1, currentPath))
      }
    })
    return list
  }

  const categoryOptions = useMemo(
    () => flattenCategories(categoryTree),
    [categoryTree]
  )

  const brandOptions: ComboboxOption[] = useMemo(
    () =>
      brands.map((b) => ({
        value: b.id,
        label: b.name,
        subLabel: b.code ? t('products.masterForm.brandCodeSub', { code: b.code }) : undefined,
        keywords: [b.name, b.code || '', b.nameAr || ''].filter(Boolean),
      })),
    [brands, t]
  )

  const uomOptions: ComboboxOption[] = useMemo(
    () =>
      units
        .filter((u) => u.isActive)
        .map((u) => ({
          value: u.id,
          label: `${u.name} (${u.symbol || u.code})`,
          subLabel: u.categoryName
            ? `${u.categoryName} • ${t('products.masterForm.brandCodeSub', { code: u.code })}`
            : t('products.masterForm.brandCodeSub', { code: u.code }),
          badge: u.isBaseUnit ? t('products.masterForm.baseUnitBadge') : undefined,
          keywords: [u.name, u.code, u.symbol || '', u.categoryName || ''].filter(Boolean),
        })),
    [units, t]
  )

  const taxOptions: ComboboxOption[] = useMemo(
    () =>
      taxes
        .filter((t) => t.isActive)
        .map((t) => ({
          value: t.id,
          label: t.effectiveRate ? `${t.name} (${t.effectiveRate})` : t.name,
          subLabel: `${t.code}${t.jurisdictionName ? ` • ${t.jurisdictionName}` : ''}`,
          badge: t.effectiveRate || undefined,
          keywords: [t.name, t.code, t.effectiveRate || '', t.jurisdictionName || ''].filter(Boolean),
        })),
    [taxes]
  )

  const selectedUom = useMemo(() => {
    return units.find((u) => u.id === watchBaseUomId)
  }, [units, watchBaseUomId])

  const uomSuggestions = useMemo(() => {
    if (!selectedUom) return []
    const code = (selectedUom.code || '').toUpperCase()
    const cat = (selectedUom.categoryName || '').toLowerCase()

    if (code === 'KG' || code === 'G' || cat.includes('mass') || cat.includes('weight')) {
      return [
        { code: '100G', value: t('products.masterForm.uomSuggestions.100G') },
        { code: '250G', value: t('products.masterForm.uomSuggestions.250G') },
        { code: '500G', value: t('products.masterForm.uomSuggestions.500G') },
        { code: '1KG', value: t('products.masterForm.uomSuggestions.1KG') },
        { code: '2KG', value: t('products.masterForm.uomSuggestions.2KG') },
        { code: '5KG', value: t('products.masterForm.uomSuggestions.5KG') },
      ]
    }
    if (code === 'L' || code === 'ML' || cat.includes('volume') || cat.includes('liquid')) {
      return [
        { code: '250ML', value: t('products.masterForm.uomSuggestions.250ML') },
        { code: '330ML', value: t('products.masterForm.uomSuggestions.330ML') },
        { code: '500ML', value: t('products.masterForm.uomSuggestions.500ML') },
        { code: '750ML', value: t('products.masterForm.uomSuggestions.750ML') },
        { code: '1L', value: t('products.masterForm.uomSuggestions.1L') },
        { code: '2L', value: t('products.masterForm.uomSuggestions.2L') },
      ]
    }
    if (code === 'PCS' || code === 'DOZEN' || cat.includes('count') || cat.includes('item')) {
      return [
        { code: '1PC', value: t('products.masterForm.uomSuggestions.1PC') },
        { code: 'PACK-3', value: t('products.masterForm.uomSuggestions.PACK-3') },
        { code: 'PACK-6', value: t('products.masterForm.uomSuggestions.PACK-6') },
        { code: 'DOZEN', value: t('products.masterForm.uomSuggestions.DOZEN') },
        { code: 'CASE-24', value: t('products.masterForm.uomSuggestions.CASE-24') },
      ]
    }
    return []
  }, [selectedUom, t])

  const availableAttrOptions: ComboboxOption[] = useMemo(() => {
    const configuredIds = new Set(configuredAttrs.map((ca) => ca.attributeId))
    return catalogAttributes
      .filter((a) => !configuredIds.has(a.id))
      .map((a) => ({
        value: a.id,
        label: a.name,
        subLabel: `${a.code} • ${a.displayType}${a.uomCategoryName ? ` • ${a.uomCategoryName}` : ''}`,
        badge: a.uomCategoryName || undefined,
        keywords: [a.name, a.code, a.uomCategoryName || ''],
      }))
  }, [catalogAttributes, configuredAttrs])

  const handleAddDimension = (attrId: string) => {
    if (!attrId) return
    const attr = catalogAttributes.find((a) => a.id === attrId)
    if (!attr) return
    if (configuredAttrs.some((ca) => ca.attributeId === attrId)) return

    setConfiguredAttrs([
      ...configuredAttrs,
      {
        attributeId: attr.id,
        attributeName: attr.name,
        attributeCode: attr.code,
        displayType: attr.displayType,
        uomCategoryId: attr.uomCategoryId,
        values: attr.values.map((v) => ({
          id: v.id,
          code: v.code,
          value: v.value,
          colorHex: v.colorHex,
          selected: true,
        })),
      },
    ])
    setSelectedAttrToAdd('')
  }

  const handleRemoveDimension = (attrId: string) => {
    setConfiguredAttrs(configuredAttrs.filter((ca) => ca.attributeId !== attrId))
  }

  const handleToggleValue = (attrId: string, valId: string) => {
    setConfiguredAttrs(
      configuredAttrs.map((ca) => {
        if (ca.attributeId !== attrId) return ca
        return {
          ...ca,
          values: ca.values.map((v) => (v.id === valId ? { ...v, selected: !v.selected } : v)),
        }
      })
    )
  }

  const handleAddSuggestedValue = async (attrId: string, item: { code: string; value: string }) => {
    const attr = catalogAttributes.find((a) => a.id === attrId)
    if (!attr) return
    const existing = attr.values.find((v) => v.code === item.code)
    let valueId = existing?.id

    if (!valueId) {
      try {
        const updated = await updateAttributeMutation.mutateAsync({
          id: attrId,
          values: [
            ...attr.values.map((v) => ({
              code: v.code,
              value: v.value,
              valueAr: v.valueAr,
              colorHex: v.colorHex,
              sortOrder: v.sortOrder,
            })),
            {
              code: item.code,
              value: item.value,
              sortOrder: attr.values.length,
            },
          ],
        })
        const newVal = updated.values.find((v: { code: string; id: string }) => v.code === item.code)
        valueId = newVal?.id
      } catch (err) {
        console.error('Failed to create suggested value in catalog', err)
      }
    }

    if (valueId) {
      setConfiguredAttrs((prev) =>
        prev.map((ca) => {
          if (ca.attributeId !== attrId) return ca
          const exists = ca.values.some((v) => v.id === valueId)
          if (exists) {
            return {
              ...ca,
              values: ca.values.map((v) => (v.id === valueId ? { ...v, selected: true } : v)),
            }
          }
          return {
            ...ca,
            values: [
              ...ca.values,
              {
                id: valueId!,
                code: item.code,
                value: item.value,
                selected: true,
              },
            ],
          }
        })
      )
    }
  }

  const handleAddCustomValue = async (attrId: string) => {
    const input = customValueInput[attrId]
    if (!input || !input.code.trim() || !input.value.trim()) return
    const attr = catalogAttributes.find((a) => a.id === attrId)
    if (!attr) return

    const valCode = input.code.trim().toUpperCase()
    const valName = input.value.trim()

    try {
      const updated = await updateAttributeMutation.mutateAsync({
        id: attrId,
        values: [
          ...attr.values.map((v) => ({
            code: v.code,
            value: v.value,
            valueAr: v.valueAr,
            colorHex: v.colorHex,
            sortOrder: v.sortOrder,
          })),
          {
            code: valCode,
            value: valName,
            sortOrder: attr.values.length,
          },
        ],
      })
      const newVal = updated.values.find((v: { code: string; id: string }) => v.code === valCode)
      if (newVal) {
        setConfiguredAttrs((prev) =>
          prev.map((ca) => {
            if (ca.attributeId !== attrId) return ca
            return {
              ...ca,
              values: [
                ...ca.values.filter((v) => v.id !== newVal.id),
                {
                  id: newVal.id,
                  code: newVal.code,
                  value: newVal.value,
                  colorHex: newVal.colorHex,
                  selected: true,
                },
              ],
            }
          })
        )
      }
      setCustomValueInput((prev) => ({ ...prev, [attrId]: { code: '', value: '' } }))
    } catch (err: any) {
      alert(err?.message || t('products.masterForm.errCustomValueFailed'))
    }
  }

  const onSubmit = async (data: CreateProductInput) => {
    setFormError(null)
    try {
      const payload: CreateProductInput = {
        ...data,
        configuredAttributes: watchHasVariants
          ? configuredAttrs.map((ca, idx) => ({
              attributeId: ca.attributeId,
              sortOrder: idx,
              attributeValueIds: ca.values.filter((v) => v.selected).map((v) => v.id),
            }))
          : [],
      }

      if (isEdit && initialData) {
        const { imageUrl: _ignoredImageUrl, galleryUrls: _ignoredGalleryUrls, ...updatePayload } =
          payload
        const updated = await updateMutation.mutateAsync({
          id: initialData.id,
          ...updatePayload,
        })
        navigate({ to: `/products/${updated.id}` })
      } else {
        const created = await createMutation.mutateAsync(payload)
        if (stagedImages.length > 0) {
          setIsUploadingStaged(true)
          let hadUploadError = false
          try {
            for (let idx = 0; idx < stagedImages.length; idx++) {
              const staged = stagedImages[idx]
              setUploadProgressText(
                t('products.masterForm.uploadingImageProgress', {
                  current: idx + 1,
                  total: stagedImages.length,
                })
              )
              try {
                const base64Content = await fileToBase64(staged.file)
                await uploadProductImageServerFn({
                  data: {
                    productId: created.id,
                    fileName: staged.file.name,
                    mimeType: staged.file.type.toLowerCase() as AllowedProductImageMime,
                    fileSizeBytes: staged.file.size,
                    base64Content,
                    isPrimary: staged.isPrimary || idx === 0,
                  },
                })
              } catch {
                hadUploadError = true
              }
            }
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: productKeys.detail(created.id) }),
              queryClient.invalidateQueries({ queryKey: productKeys.lists() }),
              queryClient.invalidateQueries({
                queryKey: productImageKeys.byProduct(created.id),
              }),
            ])
          } finally {
            setIsUploadingStaged(false)
            setUploadProgressText(null)
          }

          if (hadUploadError) {
            navigate({ to: `/products/${created.id}/edit` })
            return
          }
        }
        navigate({ to: `/products/${created.id}` })
      }
    } catch (err: any) {
      setFormError(err.message || t('products.masterForm.errSaveFailed'))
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
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
          </Button>
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              {isEdit
                ? t('products.masterForm.editTitle', { name: initialData?.name })
                : t('products.masterForm.newTitle')}
            </h1>
            <p className="text-xs text-muted-foreground">
              {t('products.masterForm.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate({ to: '/products' })}
          >
            {t('products.common.cancel')}
          </Button>
          <Button
            type="submit"
            disabled={
              isSubmitting ||
              createMutation.isPending ||
              updateMutation.isPending ||
              isUploadingStaged
            }
            className="gap-2"
          >
            <Save className="h-4 w-4" />
            {uploadProgressText
              ? uploadProgressText
              : isEdit
                ? t('products.common.saveChanges')
                : t('products.masterForm.createSubmit')}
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
              {t('products.masterForm.generalInfo')}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  {t('products.masterForm.productCodeLabel')}
                </label>
                <Input
                  {...register('productCode')}
                  onBlur={handleSuggestSku}
                  placeholder={t('products.masterForm.productCodePlaceholder')}
                  className={errors.productCode ? 'border-destructive' : ''}
                />
                {errors.productCode && (
                  <p className="text-xs text-destructive">{errors.productCode.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {t('products.masterForm.primarySkuLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={handleSuggestSku}
                    className="text-[11px] text-primary hover:underline flex items-center gap-1"
                  >
                    <Sparkles className="h-3 w-3" />
                    {t('products.masterForm.autoFill')}
                  </button>
                </div>
                <Input
                  {...register('primarySku')}
                  placeholder={t('products.masterForm.primarySkuPlaceholder')}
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
                  {t('products.masterForm.nameEnLabel')}
                </label>
                <Input
                  {...register('name')}
                  placeholder={t('products.masterForm.nameEnPlaceholder')}
                  className={errors.name ? 'border-destructive' : ''}
                />
                {errors.name && (
                  <p className="text-xs text-destructive">{errors.name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  {t('products.masterForm.nameArLabel')}
                </label>
                <Input
                  {...register('nameAr')}
                  dir="rtl"
                  placeholder={t('products.masterForm.nameArPlaceholder')}
                  className={errors.nameAr ? 'border-destructive' : ''}
                />
                {errors.nameAr && (
                  <p className="text-xs text-destructive">{errors.nameAr.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('products.masterForm.descriptionLabel')}
              </label>
              <textarea
                {...register('description')}
                rows={3}
                placeholder={t('products.masterForm.descriptionPlaceholder')}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </Card>

          {/* Classification & Inventory Units */}
          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              {t('products.masterForm.classificationTitle')}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  {t('products.masterForm.categoryLabel')}
                </label>
                <Combobox
                  id="product-category-combobox"
                  value={watchCategoryId}
                  onChange={(val) =>
                    setValue('categoryId', val, { shouldValidate: true, shouldDirty: true })
                  }
                  options={categoryOptions}
                  placeholder={t('products.masterForm.categoryPlaceholder')}
                  searchPlaceholder={t('products.masterForm.categorySearchPlaceholder')}
                  emptyText={t('products.masterForm.categoryEmpty')}
                  error={!!errors.categoryId}
                  footerAction={{
                    label: t('products.masterForm.manageCategories'),
                    icon: <ExternalLink className="h-3.5 w-3.5" />,
                    onClick: () => window.open('/products/categories', '_blank', 'noopener,noreferrer'),
                  }}
                />
                {errors.categoryId && (
                  <p className="text-xs text-destructive">{errors.categoryId.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  {t('products.masterForm.brandLabel')}
                </label>
                <Combobox
                  id="product-brand-combobox"
                  value={watchBrandId}
                  onChange={(val) =>
                    setValue('brandId', val || '', { shouldValidate: true, shouldDirty: true })
                  }
                  options={brandOptions}
                  placeholder={t('products.masterForm.brandPlaceholder')}
                  searchPlaceholder={t('products.masterForm.brandSearchPlaceholder')}
                  emptyText={t('products.masterForm.brandEmpty')}
                  allowClear
                  clearLabel={t('products.masterForm.noBrandClear')}
                  error={!!errors.brandId}
                  footerAction={{
                    label: t('products.masterForm.manageBrands'),
                    icon: <ExternalLink className="h-3.5 w-3.5" />,
                    onClick: () => window.open('/products/brands', '_blank', 'noopener,noreferrer'),
                  }}
                />
                {errors.brandId && (
                  <p className="text-xs text-destructive">{errors.brandId.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  {t('products.masterForm.productTypeLabel')}
                </label>
                <select
                  {...register('productType')}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm h-9"
                >
                  <option value="STOCKABLE">{t('products.productTypes.STOCKABLE_DESC')}</option>
                  <option value="CONSUMABLE">{t('products.productTypes.CONSUMABLE_DESC')}</option>
                  <option value="SERVICE">{t('products.productTypes.SERVICE_DESC')}</option>
                  <option value="DIGITAL">{t('products.productTypes.DIGITAL_DESC')}</option>
                  <option value="BUNDLE">{t('products.productTypes.BUNDLE_DESC')}</option>
                  <option value="KIT">{t('products.productTypes.KIT_DESC')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  {t('products.masterForm.baseUomLabel')}
                </label>
                <Combobox
                  id="product-uom-combobox"
                  value={watchBaseUomId}
                  onChange={(val) =>
                    setValue('baseUomId', val, { shouldValidate: true, shouldDirty: true })
                  }
                  options={uomOptions}
                  placeholder={
                    isUnitsLoading
                      ? t('products.masterForm.loadingUnits')
                      : t('products.masterForm.selectBaseUom')
                  }
                  searchPlaceholder={t('products.masterForm.uomSearchPlaceholder')}
                  emptyText={t('products.masterForm.uomEmpty')}
                  error={!!errors.baseUomId}
                />
                <p className="text-[11px] text-muted-foreground">
                  {t('products.masterForm.baseUomHint')}
                </p>
                {errors.baseUomId && (
                  <p className="text-xs text-destructive">{errors.baseUomId.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  {t('products.masterForm.defaultTaxLabel')}
                </label>
                <Combobox
                  id="product-tax-combobox"
                  value={watchDefaultTaxId}
                  onChange={(val) =>
                    setValue('defaultTaxId', val || '', { shouldValidate: true, shouldDirty: true })
                  }
                  options={taxOptions}
                  placeholder={
                    isTaxesLoading
                      ? t('products.masterForm.loadingTaxes')
                      : t('products.masterForm.selectTax')
                  }
                  searchPlaceholder={t('products.masterForm.taxSearchPlaceholder')}
                  emptyText={t('products.masterForm.taxEmpty')}
                  allowClear
                  clearLabel={t('products.masterForm.noTaxClear')}
                  error={!!errors.defaultTaxId}
                />
                <p className="text-[11px] text-muted-foreground">
                  {t('products.masterForm.defaultTaxHint')}
                </p>
                {errors.defaultTaxId && (
                  <p className="text-xs text-destructive">{errors.defaultTaxId.message}</p>
                )}
              </div>
            </div>

            <div className="pt-2 border-t flex items-center justify-between">
              <div>
                <span className="text-sm font-medium">{t('products.masterForm.variantsToggleTitle')}</span>
                <p className="text-xs text-muted-foreground">
                  {t('products.masterForm.variantsToggleDesc')}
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

          {/* Product Attribute Dimensions & UOM Consistency (When Variants Enabled) */}
          {watchHasVariants && (
            <Card className="p-6 space-y-4 border-primary/30 shadow-xs">
              <div className="flex items-center justify-between gap-4 flex-wrap border-b pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <div>
                    <h2 className="text-sm font-semibold tracking-wide uppercase text-foreground">
                      {t('products.masterForm.dimensionsTitle')}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {t('products.masterForm.dimensionsSubtitle', {
                        uom: selectedUom?.name || t('products.masterForm.baseUnitFallback'),
                      })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCatalogDialogOpen(true)}
                    className="gap-1 text-xs"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    {t('products.masterForm.manageGlobalCatalog')}
                  </Button>
                </div>
              </div>

              {/* Add Dimension Combobox */}
              <div className="flex flex-col sm:flex-row items-center gap-3 bg-muted/30 p-3 rounded-lg border">
                <div className="flex-1 w-full">
                  <Combobox
                    options={availableAttrOptions}
                    value={selectedAttrToAdd}
                    onChange={(val) => {
                      setSelectedAttrToAdd(val)
                      if (val) handleAddDimension(val)
                    }}
                    placeholder={t('products.masterForm.attachDimensionPlaceholder')}
                    searchPlaceholder={t('products.masterForm.attachDimensionSearch')}
                    emptyText={t('products.masterForm.attachDimensionEmpty')}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={!selectedAttrToAdd}
                  onClick={() => handleAddDimension(selectedAttrToAdd)}
                  className="gap-1 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t('products.masterForm.addDimension')}
                </Button>
              </div>

              {/* Configured Dimensions List */}
              {configuredAttrs.length === 0 ? (
                <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                  {t('products.masterForm.noDimensions')}
                </div>
              ) : (
                <div className="space-y-4">
                  {configuredAttrs.map((ca) => (
                    <div key={ca.attributeId} className="rounded-lg border bg-card p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">{ca.attributeName}</span>
                          <span className="font-mono text-xs rounded bg-muted px-1.5 py-0.5 text-muted-foreground">
                            {ca.attributeCode}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            ({ca.displayType})
                          </span>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveDimension(ca.attributeId)}
                          className="h-7 text-xs text-muted-foreground hover:text-destructive gap-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {t('products.masterForm.removeDimension')}
                        </Button>
                      </div>

                      {/* UOM-Consistent Suggestions Bar */}
                      {uomSuggestions.length > 0 && (
                        <div className="rounded bg-primary/5 border border-primary/15 p-2.5 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs text-primary font-medium">
                            <Scale className="h-3.5 w-3.5" />
                            <span>
                              {t('products.masterForm.suggestedValuesLabel')} (
                              <span className="font-bold">{selectedUom?.name}</span>):
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {uomSuggestions.map((s) => {
                              const alreadyAdded = ca.values.some((v) => v.code === s.code)
                              return (
                                <button
                                  key={s.code}
                                  type="button"
                                  onClick={() => handleAddSuggestedValue(ca.attributeId, s)}
                                  className={`text-[11px] rounded px-2 py-0.5 border font-mono transition-colors ${
                                    alreadyAdded
                                      ? 'bg-primary/20 border-primary text-primary font-bold'
                                      : 'bg-background hover:bg-muted border-border text-muted-foreground'
                                  }`}
                                >
                                  + {s.value}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* Values Selector Pills */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-muted-foreground">
                          {t('products.masterForm.selectedValuesCount', {
                            count: ca.values.filter((v) => v.selected).length,
                          })}
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {ca.values.map((val) => (
                            <button
                              key={val.id}
                              type="button"
                              onClick={() => handleToggleValue(ca.attributeId, val.id)}
                              className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors ${
                                val.selected
                                  ? 'border-primary bg-primary text-primary-foreground font-medium'
                                  : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted'
                              }`}
                            >
                              {val.colorHex && (
                                <span
                                  className="h-2.5 w-2.5 rounded-full border border-black/20"
                                  style={{ backgroundColor: val.colorHex }}
                                />
                              )}
                              <span>{val.value}</span>
                              <span className="font-mono text-[10px] opacity-75">({val.code})</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Add Custom Value Inline Input */}
                      <div className="flex items-center gap-2 pt-1 border-t">
                        <Input
                          placeholder={t('products.masterForm.customCodePlaceholder')}
                          value={customValueInput[ca.attributeId]?.code || ''}
                          onChange={(e) =>
                            setCustomValueInput({
                              ...customValueInput,
                              [ca.attributeId]: {
                                code: e.target.value.toUpperCase(),
                                value: customValueInput[ca.attributeId]?.value || '',
                              },
                            })
                          }
                          className="w-28 text-xs font-mono h-8 uppercase"
                        />
                        <Input
                          placeholder={t('products.masterForm.customValuePlaceholder')}
                          value={customValueInput[ca.attributeId]?.value || ''}
                          onChange={(e) =>
                            setCustomValueInput({
                              ...customValueInput,
                              [ca.attributeId]: {
                                code: customValueInput[ca.attributeId]?.code || '',
                                value: e.target.value,
                              },
                            })
                          }
                          className="flex-1 text-xs h-8"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleAddCustomValue(ca.attributeId)}
                          disabled={
                            !customValueInput[ca.attributeId]?.code?.trim() ||
                            !customValueInput[ca.attributeId]?.value?.trim() ||
                            updateAttributeMutation.isPending
                          }
                          className="h-8 text-xs gap-1"
                        >
                          <Plus className="h-3 w-3" />
                          {t('products.masterForm.addValueBtn')}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Sidebar Cards: Storage Compliance & Tracking */}
        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
              <Thermometer className="h-4 w-4 text-primary" />
              {t('products.masterForm.storageHandlingTitle')}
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
                  {t('products.masterForm.coldChainCheckbox')}
                </label>
              </div>

              {watchRequiresRefrig && (
                <div className="grid grid-cols-2 gap-2 pt-1 ps-6">
                  <div>
                    <label className="text-[11px] text-muted-foreground">{t('products.masterForm.minTempLabel')}</label>
                    <Input
                      type="number"
                      step="0.5"
                      {...register('minStorageTemp', { valueAsNumber: true })}
                      placeholder={t('products.masterForm.minTempPlaceholder')}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">{t('products.masterForm.maxTempLabel')}</label>
                    <Input
                      type="number"
                      step="0.5"
                      {...register('maxStorageTemp', { valueAsNumber: true })}
                      placeholder={t('products.masterForm.maxTempPlaceholder')}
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
                  {t('products.masterForm.fragileCheckbox')}
                </label>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" />
              {t('products.masterForm.traceabilityTitle')}
            </h2>

            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="trackExpiration"
                  {...register('trackExpiration')}
                  className="h-4 w-4 rounded border-gray-300 text-primary"
                />
                <label htmlFor="trackExpiration">{t('products.masterForm.trackExpiration')}</label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="trackBatchLot"
                  {...register('trackBatchLot')}
                  className="h-4 w-4 rounded border-gray-300 text-primary"
                />
                <label htmlFor="trackBatchLot">{t('products.masterForm.trackBatchLot')}</label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="trackSerialNumber"
                  {...register('trackSerialNumber')}
                  className="h-4 w-4 rounded border-gray-300 text-primary"
                />
                <label htmlFor="trackSerialNumber">{t('products.masterForm.trackSerialNumber')}</label>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">
              {t('products.masterForm.mediaSectionTitle')}
            </h2>

            {isEdit && initialData?.id ? (
              <ProductImageManager
                mode="edit"
                productId={initialData.id}
                images={liveEditImages ?? initialData.images ?? []}
                legacyImageUrl={initialData.imageUrl}
                productStatus={initialData.status}
                productName={initialData.name}
              />
            ) : (
              <ProductImageManager
                mode="create"
                stagedImages={stagedImages}
                onStagedImagesChange={setStagedImages}
                isUploading={isUploadingStaged}
                uploadProgressText={uploadProgressText}
                productName={watch('name') || undefined}
              />
            )}
          </Card>

          {isEdit && initialData?.id && (
            <>
              <ProductTaxAssignmentPanel productId={initialData.id} />
              <MinimumSellingPriceCard
                productId={initialData.id}
                defaultUomId={initialData.baseUomId ? String(initialData.baseUomId) : undefined}
              />
            </>
          )}
        </div>
      </div>

      <AttributeManagerDialog
        open={isCatalogDialogOpen}
        onOpenChange={setIsCatalogDialogOpen}
      />
    </form>
  )
}

