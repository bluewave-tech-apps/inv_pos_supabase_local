import { ClipboardCheck, Loader2, Lock, Users } from 'lucide-react'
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
import type {
  DashboardAuthorizationMetadata,
  StockCountDetailDTO,
} from '../../types/dashboard.types'

export function StockCountDetailDrawer({
  countId,
  onClose,
}: {
  countId: string | null
  onClose: () => void
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()

  const detailQ = useDashboardQuery<StockCountDetailDTO>(
    ['dashboard', 'stock-count', 'detail', countId],
    `/api/dashboard/stock-count/${countId ?? ''}`,
    undefined,
    Boolean(countId),
    { keepPrevious: false },
  )

  const detail = detailQ.data?.data
  const progressPct =
    detail && detail.total_eligible_items > 0
      ? Math.round((detail.completed_eligible_items / detail.total_eligible_items) * 100)
      : 0

  return (
    <Sheet open={Boolean(countId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side={isRtl ? 'left' : 'right'} className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-primary-text" />
            {detail ? detail.count_reference : isRtl ? 'تفاصيل جلسة الجرد' : 'Stock Count Session'}
          </SheetTitle>
          <SheetDescription>
            {detail
              ? `${detail.scope_summary} • ${detail.branch_name}`
              : isRtl
                ? 'تقدم الجرد والفروقات والقيود التشغيلية'
                : 'Distinct-item progress, variances, and operational restrictions'}
          </SheetDescription>
        </SheetHeader>

        {detailQ.isLoading ? (
          <div role="status" aria-live="polite" className="mt-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />
            <span>{isRtl ? 'جارٍ تحميل بيانات الجرد...' : 'Loading stock count session...'}</span>
          </div>
        ) : detailQ.isError || !detail ? (
          <div role="alert" className="mt-6 rounded-lg border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-4 text-xs text-[var(--status-rose-text)]">
            {detailQ.error?.message ??
              (isRtl ? 'تعذر تحميل تفاصيل الجرد.' : 'Failed to load stock count session.')}
          </div>
        ) : (
          <div className="mt-6 space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-card/60 p-3">
              <div>
                <div className="text-[11px] text-muted-foreground">
                  {isRtl ? 'الحالة' : 'Status'}
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <AirtableBadge variant="amber">{detail.status}</AirtableBadge>
                  <AirtableBadge variant="slate">{detail.lock_mode}</AirtableBadge>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">
                  {isRtl ? 'الاعتماد وإعادة العد' : 'Approval & Recount'}
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <AirtableBadge variant="blue">{detail.approval_status}</AirtableBadge>
                  {detail.recount_status !== 'NONE' && (
                    <AirtableBadge variant="rose">{detail.recount_status}</AirtableBadge>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">
                  {isRtl ? 'تقدم الجرد (أصناف مميزة)' : 'Eligible Item Progress'}
                </div>
                <div className="mt-1 font-mono font-semibold text-foreground">
                  {detail.completed_eligible_items} / {detail.total_eligible_items} ({progressPct}%)
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">
                  {isRtl ? 'الفروقات (عجز / فائض)' : 'Variances (Short / Surplus)'}
                </div>
                <div className="mt-1 font-mono font-semibold text-foreground">
                  {detail.variance_count} items (−{detail.shortage_quantity} / +
                  {detail.surplus_quantity})
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
                <Users className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
                {isRtl ? 'المكلفون بالجرد' : 'Assigned Employees'}
              </h3>
              {detail.assigned_employees.length === 0 ? (
                <p className="text-muted-foreground">
                  {isRtl ? 'لا يوجد موظفون معينون.' : 'No assigned employees recorded.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {detail.assigned_employees.map((e) => (
                    <AirtableBadge key={e.employee_id} variant="slate">
                      {e.name}
                    </AirtableBadge>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
                <Lock className="h-3.5 w-3.5 text-[var(--status-amber-text)]" aria-hidden="true" />
                {isRtl
                  ? 'القيود التشغيلية النشطة'
                  : `Active Operational Restrictions (${detail.active_restrictions.length})`}
              </h3>
              {detail.active_restrictions.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-3 text-muted-foreground">
                  {isRtl
                    ? 'لا توجد قيود تشغيلية نشطة على هذا المخزن حالياً.'
                    : 'No active operational locks on this session.'}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {detail.active_restrictions.map((r) => (
                    <div
                      key={r.lock_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2"
                    >
                      <div>
                        <span className="font-semibold text-foreground">{r.lock_mode}</span>{' '}
                        <span className="text-muted-foreground">({r.scope_type})</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {r.blocks_pos_checkout && (
                          <AirtableBadge variant="rose">
                            {isRtl ? 'يوقف نقاط البيع' : 'Blocks POS Checkout'}
                          </AirtableBadge>
                        )}
                        {r.requires_supervisor_override && (
                          <AirtableBadge variant="amber">
                            {isRtl ? 'يتطلب موافقة مشرف' : 'Supervisor Override'}
                          </AirtableBadge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
