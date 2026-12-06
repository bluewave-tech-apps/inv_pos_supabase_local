import React, { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  Package,
  Search,
  Plus,
  Filter,
  Eye,
  Edit2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useProducts } from '../hooks/useProducts'
import { useCategoryTree } from '../hooks/useProductCategories'
import { useBrands } from '../hooks/useBrands'
import { useProductFilterStore } from '../stores/product-filter.store'
import type { ProductSummaryDto, ProductType, ProductStatus } from '../types/products.types'
import { formatLocaleNumber } from '@/lib/i18n/format'
import { ProductImageLightbox, type ProductLightboxSlide } from './ProductImageLightbox'

export function ProductCatalogTable() {
  const { t, i18n } = useTranslation()
  const {
    search,
    categoryId,
    brandId,
    productType,
    status,
    hasVariants,
    page,
    pageSize,
    sortBy,
    sortOrder,
    setSearch,
    setCategoryId,
    setBrandId,
    setProductType,
    setStatus,
    setHasVariants,
    setPage,
    setPageSize,
    resetFilters,
  } = useProductFilterStore()

  const { data: response, isLoading } = useProducts({
    search: search || undefined,
    categoryId: categoryId || undefined,
    brandId: brandId || undefined,
    productType,
    status,
    hasVariants,
    page,
    pageSize,
    sortBy,
    sortOrder,
  })

  const { data: categoryTree = [] } = useCategoryTree()
  const { data: brands = [] } = useBrands()

  const products = response?.data || []
  const total = response?.total || 0
  const totalPages = Math.ceil(total / pageSize) || 1
  const [lightboxProduct, setLightboxProduct] = useState<{
    name: string
    slides: ProductLightboxSlide[]
  } | null>(null)

  const columns = useMemo<ColumnDef<ProductSummaryDto>[]>(
    () => [
      {
        accessorKey: 'name',
        header: t('products.catalog.colProduct'),
        cell: ({ row }) => {
          const p = row.original
          const urls =
            p.galleryUrls && p.galleryUrls.length > 0
              ? p.galleryUrls
              : p.imageUrl
                ? [p.imageUrl]
                : []
          const photoCount = Math.max(p.imageCount || 0, urls.length)

          return (
            <div className="flex items-center gap-3">
              {urls.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxProduct({
                      name: p.name,
                      slides: urls.map((url, idx) => ({
                        id: `${p.id}-${idx}`,
                        url,
                        fileName: `${p.name} (${idx + 1})`,
                        isPrimary: idx === 0,
                      })),
                    })
                  }
                  className="relative h-10 w-10 rounded-lg bg-muted border flex items-center justify-center shrink-0 overflow-hidden hover:ring-2 hover:ring-primary/50 transition-all cursor-pointer"
                  title={t('products.catalog.previewPhotos')}
                >
                  <img
                    src={p.imageUrl || urls[0]}
                    alt={p.name}
                    className="h-full w-full object-cover"
                  />
                  {photoCount > 1 && (
                    <span className="absolute bottom-0.5 end-0.5 rounded bg-black/75 text-foreground px-1 text-[9px] font-mono leading-tight">
                      {photoCount}
                    </span>
                  )}
                </button>
              ) : (
                <div className="h-10 w-10 rounded-lg bg-muted border flex items-center justify-center shrink-0 overflow-hidden">
                  <Package className="h-5 w-5 text-muted-foreground opacity-60" />
                </div>
              )}
              <div className="min-w-0">
                <Link
                  to="/products/$productId"
                  params={{ productId: p.id }}
                  className="font-medium text-foreground hover:text-primary transition-colors text-sm line-clamp-1"
                >
                  {p.name}
                </Link>
                {p.nameAr && (
                  <div className="text-xs text-muted-foreground font-arabic line-clamp-1">
                    {p.nameAr}
                  </div>
                )}
                <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                  {p.productCode}
                </div>
              </div>
            </div>
          )
        },
      },
      {
        accessorKey: 'primarySku',
        header: t('products.catalog.colSkuBarcode'),
        cell: ({ row }) => (
          <span className="font-mono text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">
            {row.original.primarySku}
          </span>
        ),
      },
      {
        accessorKey: 'categoryName',
        header: t('products.catalog.colCategoryBrand'),
        cell: ({ row }) => (
          <div>
            <div className="text-sm font-medium">{row.original.categoryName}</div>
            <div className="text-xs text-muted-foreground">
              {row.original.brandName || t('products.catalog.noBrand')}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'productType',
        header: t('products.catalog.colType'),
        cell: ({ row }) => {
          const type = row.original.productType
          const typeColors: Record<ProductType, string> = {
            STOCKABLE: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
            CONSUMABLE: 'bg-slate-500/10 text-muted-foreground border-slate-500/20',
            SERVICE: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
            DIGITAL: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
            BUNDLE: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
            KIT: 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20',
          }

          return (
            <span
              className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${
                typeColors[type] || 'bg-muted text-muted-foreground'
              }`}
            >
              {t(`products.productTypes.${type}`, { defaultValue: type })}
            </span>
          )
        },
      },
      {
        accessorKey: 'status',
        header: t('products.catalog.colStatus'),
        cell: ({ row }) => {
          const status = row.original.status
          const statusColors: Record<ProductStatus, string> = {
            DRAFT: 'bg-slate-500/10 text-muted-foreground border-slate-500/20',
            PENDING_APPROVAL: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
            ACTIVE: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
            INACTIVE: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
            ARCHIVED: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
            REJECTED: 'bg-red-500/10 text-red-500 border-red-500/20',
          }

          return (
            <span
              className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${
                statusColors[status] || 'bg-muted text-muted-foreground'
              }`}
            >
              {t(`products.statusCodes.${status}`, { defaultValue: status.replace('_', ' ') })}
            </span>
          )
        },
      },
      {
        accessorKey: 'hasVariants',
        header: t('products.catalog.colVariants'),
        cell: ({ row }) => {
          const p = row.original
          return p.hasVariants ? (
            <Link
              to="/products/$productId/variants"
              params={{ productId: p.id }}
              className="text-xs text-primary hover:underline font-medium inline-flex items-center gap-1"
            >
              <Layers className="h-3.5 w-3.5" />
              {t(
                p.variantCount === 1
                  ? 'products.catalog.variantCountOne'
                  : 'products.catalog.variantCountOther',
                { count: p.variantCount }
              )}
            </Link>
          ) : (
            <span className="text-xs text-muted-foreground">{t('products.catalog.simpleItem')}</span>
          )
        },
      },
      {
        accessorKey: 'baseUomName',
        header: t('products.catalog.colBaseUom'),
        cell: ({ row }) => (
          <span className="text-xs font-medium text-foreground">{row.original.baseUomName}</span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => {
          const p = row.original
          return (
            <div className="flex items-center justify-end gap-1">
              <Link to="/products/$productId" params={{ productId: p.id }}>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title={t('products.catalog.viewDetails')}>
                  <Eye className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                </Button>
              </Link>
              <Link to="/products/$productId/edit" params={{ productId: p.id }}>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0" title={t('products.catalog.editProduct')}>
                  <Edit2 className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                </Button>
              </Link>
            </div>
          )
        },
      },
    ],
    [t]
  )

  const table = useReactTable({
    data: products,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    pageCount: totalPages,
  })

  return (
    <div className="space-y-4">
      {/* Search & Filter Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-1 min-w-[280px]">
          <div className="relative flex-1">
            <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('products.catalog.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-9"
            />
          </div>

          <select
            value={categoryId || ''}
            onChange={(e) => setCategoryId(e.target.value || undefined)}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm h-9"
          >
            <option value="">{t('products.catalog.allCategories')}</option>
            {categoryTree.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={productType || ''}
            onChange={(e) => setProductType((e.target.value as ProductType) || undefined)}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm h-9"
          >
            <option value="">{t('products.catalog.allTypes')}</option>
            <option value="STOCKABLE">{t('products.productTypes.STOCKABLE')}</option>
            <option value="CONSUMABLE">{t('products.productTypes.CONSUMABLE')}</option>
            <option value="SERVICE">{t('products.productTypes.SERVICE')}</option>
            <option value="DIGITAL">{t('products.productTypes.DIGITAL')}</option>
            <option value="BUNDLE">{t('products.productTypes.BUNDLE')}</option>
            <option value="KIT">{t('products.productTypes.KIT')}</option>
          </select>

          <select
            value={status || ''}
            onChange={(e) => setStatus((e.target.value as ProductStatus) || undefined)}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm h-9"
          >
            <option value="">{t('products.catalog.allStatuses')}</option>
            <option value="DRAFT">{t('products.statusCodes.DRAFT')}</option>
            <option value="PENDING_APPROVAL">{t('products.statusCodes.PENDING_APPROVAL')}</option>
            <option value="ACTIVE">{t('products.statusCodes.ACTIVE')}</option>
            <option value="INACTIVE">{t('products.statusCodes.INACTIVE')}</option>
            <option value="ARCHIVED">{t('products.statusCodes.ARCHIVED')}</option>
            <option value="REJECTED">{t('products.statusCodes.REJECTED')}</option>
          </select>

          {(search || categoryId || brandId || productType || status || hasVariants !== undefined) && (
            <Button variant="ghost" size="sm" onClick={resetFilters} className="text-xs h-9">
              {t('products.common.reset')}
            </Button>
          )}
        </div>

        <Link to="/products/new">
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            {t('products.catalog.newProduct')}
          </Button>
        </Link>
      </div>

      {/* Main Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="py-20 text-center text-muted-foreground">{t('products.catalog.loading')}</div>
        ) : products.length === 0 ? (
          <div className="py-20 text-center text-muted-foreground space-y-3">
            <Package className="h-10 w-10 mx-auto opacity-30" />
            <p className="text-base font-medium">{t('products.catalog.emptyTitle')}</p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              {t('products.catalog.emptyDesc')}
            </p>
            <Link to="/products/new">
              <Button size="sm" className="mt-2">
                {t('products.catalog.createFirst')}
              </Button>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="bg-muted/50 text-muted-foreground font-medium text-xs border-b">
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <th key={header.id} className="py-3 px-4">
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-border">
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-accent/40 transition-colors">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="py-3 px-4">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {total > 0 && (
          <div className="p-4 border-t flex items-center justify-between gap-4 flex-wrap text-xs text-muted-foreground">
            <div>
              {t('products.catalog.showingRange', {
                from: formatLocaleNumber(Math.min((page - 1) * pageSize + 1, total), i18n.language),
                to: formatLocaleNumber(Math.min(page * pageSize, total), i18n.language),
                total: formatLocaleNumber(total, i18n.language),
              })}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="rounded-md border border-input bg-background px-2 py-1 text-xs"
              >
                <option value={10}>{t('products.catalog.perPage', { count: 10 })}</option>
                <option value={20}>{t('products.catalog.perPage', { count: 20 })}</option>
                <option value={50}>{t('products.catalog.perPage', { count: 50 })}</option>
                <option value={100}>{t('products.catalog.perPage', { count: 100 })}</option>
              </select>

              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className="h-8 w-8 p-0"
                >
                  <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
                </Button>
                <span className="px-2 font-medium text-foreground">
                  {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage(page + 1)}
                  className="h-8 w-8 p-0"
                >
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      <ProductImageLightbox
        slides={lightboxProduct?.slides || []}
        open={Boolean(lightboxProduct)}
        onOpenChange={(open) => {
          if (!open) setLightboxProduct(null)
        }}
        productName={lightboxProduct?.name}
      />
    </div>
  )
}

