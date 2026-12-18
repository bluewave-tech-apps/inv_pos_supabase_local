import { Loader2, Package, Warehouse } from 'lucide-react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import type { DashboardAuthorizationMetadata, ProductDetailDTO } from '../../types/dashboard.types'

export function ProductDetailDrawer({
  productId,
  onClose,
  authMeta,
}: {
  productId: string | null
  onClose: () => void
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const canViewValuation = authMeta.permissions['dashboard.inventory.valuation.view']

  const detailQ = useDashboardQuery<ProductDetailDTO>(
    ['dashboard', 'products', 'detail', productId],
    `/api/dashboard/products/${productId ?? ''}`,
    undefined,
    Boolean(productId),
    { keepPrevious: false },
  )

  const detail = detailQ.data?.data

  return (
    <Sheet open={Boolean(productId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side={isRtl ? 'left' : 'right'} className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Package className="h-4 w-4 text-primary-text" />
            {detail
              ? isRtl && detail.product.name_ar
                ? detail.product.name_ar
                : detail.product.name
              : isRtl
                ? 'تفاصيل المنتج'
                : 'Product Details'}
          </SheetTitle>
          <SheetDescription>
            {detail
              ? `${detail.product.product_code} • SKU: ${detail.product.primary_sku}`
              : isRtl
                ? 'عرض تشغيلي للكتالوج والأرصدة عبر المخازن'
                : 'Operational catalog and multi-warehouse stock summary'}
          </SheetDescription>
        </SheetHeader>

        {detailQ.isLoading ? (
          <div role="status" aria-live="polite" className="mt-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />
            <span>{isRtl ? 'جارٍ تحميل بيانات المنتج...' : 'Loading product details...'}</span>
          </div>
        ) : detailQ.isError || !detail ? (
          <div role="alert" className="mt-6 rounded-lg border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-4 text-xs text-[var(--status-rose-text)]">
            {detailQ.error?.message ??
              (isRtl ? 'تعذر تحميل تفاصيل المنتج.' : 'Failed to load product details.')}
          </div>
        ) : (
          <div className="mt-6 space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-card/60 p-3">
              <div>
                <div className="text-[11px] text-muted-foreground">
                  {isRtl ? 'الحالة' : 'Status'}
                </div>
                <div className="mt-1">
                  <AirtableBadge
                    variant={
                      detail.product.status === 'ACTIVE'
                        ? 'emerald'
                        : detail.product.status === 'PENDING_APPROVAL'
                          ? 'amber'
                          : 'slate'
                    }
                  >
                    {detail.product.status}
                  </AirtableBadge>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">
                  {isRtl ? 'التصنيف / العلامة' : 'Category / Brand'}
                </div>
                <div className="mt-1 font-medium text-foreground">
                  {detail.product.category_name}
                  {detail.product.brand_name ? ` • ${detail.product.brand_name}` : ''}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">
                  {isRtl ? 'النوع' : 'Product Type'}
                </div>
                <div className="mt-1 font-medium text-foreground">
                  {detail.product.product_type}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">
                  {isRtl ? 'وحدة القياس الأساسية' : 'Base UOM'}
                </div>
                <div className="mt-1 font-mono font-medium text-foreground">
                  {detail.product.base_uom}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
                <Warehouse className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
                {isRtl ? 'الأرصدة حسب المخزن' : 'Stock by Warehouse'}
              </h3>
              {detail.stock_by_warehouse.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-3 text-muted-foreground">
                  {isRtl
                    ? 'لا توجد أرصدة مسجلة في النطاق المصرح.'
                    : 'No stock balances in authorized scope.'}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {detail.stock_by_warehouse.map((w) => (
                    <div
                      key={w.warehouse_id}
                      className="flex items-center justify-between rounded-lg border border-border bg-background/60 px-3 py-2"
                    >
                      <span className="font-medium text-foreground">{w.warehouse_name}</span>
                      <div className="flex items-center gap-3 font-mono text-[11px]">
                        <span>
                          {isRtl ? 'فعلي:' : 'OnHand:'} {w.on_hand_quantity}
                        </span>
                        <span className="text-[var(--status-emerald-text)]">
                          {isRtl ? 'متاح:' : 'Avail:'} {w.available_quantity}
                        </span>
                        <span className="text-[var(--status-amber-text)]">
                          {isRtl ? 'محجوز:' : 'Res:'} {w.reserved_quantity}
                        </span>
                        {canViewValuation && w.unit_cost !== null && (
                          <span className="text-muted-foreground">
                            {isRtl ? 'تكلفة:' : 'Cost:'} {w.unit_cost}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {detail.product.variants.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold text-foreground">
                  {isRtl ? 'المتغيرات' : `Variants (${detail.product.variants.length})`}
                </h3>
                <div className="space-y-1">
                  {detail.product.variants.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded border border-border px-2.5 py-1.5"
                    >
                      <span>{v.variant_name}</span>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="text-muted-foreground">{v.sku}</span>
                        <AirtableBadge variant={v.is_active ? 'emerald' : 'slate'}>
                          {v.is_active ? 'ACTIVE' : 'INACTIVE'}
                        </AirtableBadge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detail.product.approval_history.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold text-foreground">
                  {isRtl ? 'سجل الاعتماد' : 'Approval History'}
                </h3>
                <div className="space-y-1.5">
                  {detail.product.approval_history.map((h) => (
                    <div
                      key={h.id}
                      className="rounded border border-border bg-background/50 px-2.5 py-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{h.action}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {new Date(h.created_at).toLocaleString()}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {h.from_status ?? '—'} → {h.to_status}
                        {h.comments ? ` • ${h.comments}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
