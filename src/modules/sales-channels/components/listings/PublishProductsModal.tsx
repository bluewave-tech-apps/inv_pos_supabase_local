import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { PackagePlus, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { listActiveCatalogPickerServerFn } from '../../api/sales-channels-listings.api'

interface PublishProductsModalProps {
  open: boolean
  channelId: string
  categories: Array<{ id: string; code: string; name: string }>
  brands: Array<{ id: string; code: string; name: string }>
  isSubmitting: boolean
  errorMessage?: string | null
  onClose: () => void
  onSubmitBatch: (payload: {
    targetStatus: 'PUBLISHED' | 'UNPUBLISHED'
    items: Array<{ productId: string; productVariantId: string | null }>
    reason?: string
  }) => Promise<void>
}

export function PublishProductsModal({
  open,
  channelId,
  categories,
  brands,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmitBatch,
}: PublishProductsModalProps) {
  const { t } = useTranslation('sales-channels')
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [brandId, setBrandId] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<
    Record<string, { productId: string; productVariantId: string | null }>
  >({})

  const catalogQuery = useQuery({
    queryKey: [
      'sales-channels',
      'catalog-picker',
      channelId,
      search,
      categoryId,
      brandId,
      page,
    ],
    enabled: open,
    queryFn: () =>
      listActiveCatalogPickerServerFn({
        data: {
          channelId,
          search: search.trim() || undefined,
          categoryId: categoryId || undefined,
          brandId: brandId || undefined,
          page,
          pageSize: 15,
        },
      }),
  })

  const toggleItem = (productId: string, productVariantId: string | null) => {
    const key = `${productId}:${productVariantId ?? 'NULL'}`
    setSelected((prev) => {
      const next = { ...prev }
      if (next[key]) {
        delete next[key]
      } else if (Object.keys(next).length < 500) {
        next[key] = { productId, productVariantId }
      }
      return next
    })
  }

  const selectedList = Object.values(selected)

  return (
    <Dialog open={open} onOpenChange={(val) => !val && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-amber-500" />
            {t('listings.publishModal.title')}
          </DialogTitle>
          <DialogDescription>
            {t('listings.publishModal.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute start-2.5 top-2.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder={t('listings.publishModal.searchPlaceholder')}
              className="ps-8 h-8 text-xs"
            />
          </div>
          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value)
              setPage(1)
            }}
            className="h-8 rounded-md border border-border bg-card px-2 text-xs"
          >
            <option value="">{t('listings.publishModal.allCategories')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={brandId}
            onChange={(e) => {
              setBrandId(e.target.value)
              setPage(1)
            }}
            className="h-8 rounded-md border border-border bg-card px-2 text-xs"
          >
            <option value="">{t('listings.publishModal.allBrands')}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto border border-border rounded-md divide-y divide-slate-200 dark:divide-border">
          {catalogQuery.isLoading ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              {t('listings.publishModal.loading')}
            </div>
          ) : !catalogQuery.data?.items.length ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              {t('listings.publishModal.empty')}
            </div>
          ) : (
            catalogQuery.data.items.map((product) => {
              const pKey = `${product.productId}:NULL`
              return (
                <div key={product.productId} className="p-3 space-y-2 text-xs">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(selected[pKey])}
                        onChange={() => toggleItem(product.productId, null)}
                      />
                      <span className="font-mono font-semibold">{product.productCode}</span>
                      <span>{product.productName}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {product.categoryName && (
                        <Badge variant="outline" className="text-[10px]">
                          {product.categoryName}
                        </Badge>
                      )}
                      {product.alreadyListedProductLevel && (
                        <Badge variant="secondary" className="text-[10px]">
                          {t('listings.publishModal.listedBadge')}
                        </Badge>
                      )}
                    </div>
                  </label>

                  {product.variants.length > 0 && (
                    <div className="ps-6 space-y-1 border-s border-border">
                      {product.variants.map((v) => {
                        const vKey = `${product.productId}:${v.variantId}`
                        return (
                          <label
                            key={v.variantId}
                            className="flex items-center justify-between gap-2 cursor-pointer text-[11px]"
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={Boolean(selected[vKey])}
                                onChange={() => toggleItem(product.productId, v.variantId)}
                              />
                              <span className="font-mono">{v.sku}</span>
                              <span className="text-muted-foreground">{v.variantName}</span>
                            </div>
                            {v.alreadyListed && (
                              <Badge variant="secondary" className="text-[10px]">
                                {t('listings.publishModal.listedBadge')}
                              </Badge>
                            )}
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {t('listings.publishModal.paginationSummary', {
              selected: selectedList.length,
              page: catalogQuery.data?.page ?? 1,
              totalPages: catalogQuery.data?.totalPages ?? 1,
            })}
          </span>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              disabled={(catalogQuery.data?.page ?? 1) <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {t('listings.publishModal.prev')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              disabled={
                (catalogQuery.data?.page ?? 1) >= (catalogQuery.data?.totalPages ?? 1)
              }
              onClick={() => setPage((p) => p + 1)}
            >
              {t('listings.common.next')}
            </Button>
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
            {errorMessage}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            {t('listings.common.cancel')}
          </Button>
          <Button
            size="sm"
            disabled={isSubmitting || selectedList.length === 0}
            onClick={async () => {
              await onSubmitBatch({
                targetStatus: 'PUBLISHED',
                items: selectedList,
                reason: t('listings.workspace.auditReasons.publishedFromPicker'),
              })
              setSelected({})
            }}
          >
            {isSubmitting
              ? t('listings.publishModal.publishing')
              : t('listings.publishModal.publishSelected', { count: selectedList.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

