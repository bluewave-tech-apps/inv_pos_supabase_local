import { createFileRoute } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowLeftRight,
  Bell,
  Boxes,
  ClipboardCheck,
  Loader2,
  Package,
  Radio,
  ShoppingCart,
  Store,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { DashboardDeniedCard } from '@/modules/dashboard/components/DashboardEmptyOrDenied'
import { DashboardFilterBar } from '@/modules/dashboard/components/DashboardFilterBar'
import { DashboardTabSkeleton } from '@/modules/dashboard/components/DashboardTabSkeleton'
import {
  useDashboardPermissions,
  useDashboardQuery,
} from '@/modules/dashboard/hooks/useDashboardApi'
import {
  type DashboardTabKey,
  useDashboardRealtime,
} from '@/modules/dashboard/realtime/useDashboardRealtime'
import { useDashboardFilterStore } from '@/modules/dashboard/stores/dashboard-filter.store'
import type {
  DashboardPermissionKey,
  NotificationsSummaryDTO,
} from '@/modules/dashboard/types/dashboard.types'
import { requireAuth } from '@/modules/rbac/utils/route-guards'

const OverviewTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/OverviewTab').then((m) => ({
    default: m.OverviewTab,
  })),
)
const ProductsTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/ProductsTab').then((m) => ({
    default: m.ProductsTab,
  })),
)
const InventoryTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/InventoryTab').then((m) => ({
    default: m.InventoryTab,
  })),
)
const PurchasingTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/PurchasingTab').then((m) => ({
    default: m.PurchasingTab,
  })),
)
const ReceivingTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/ReceivingTab').then((m) => ({
    default: m.ReceivingTab,
  })),
)
const PosTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/PosTab').then((m) => ({
    default: m.PosTab,
  })),
)
const ShiftsTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/ShiftsTab').then((m) => ({
    default: m.ShiftsTab,
  })),
)
const StockCountTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/StockCountTab').then((m) => ({
    default: m.StockCountTab,
  })),
)
const TransfersTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/TransfersTab').then((m) => ({
    default: m.TransfersTab,
  })),
)
const NotificationsTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/NotificationsTab').then((m) => ({
    default: m.NotificationsTab,
  })),
)
const AnalyticsTab = lazy(() =>
  import('@/modules/dashboard/components/tabs/AnalyticsTab').then((m) => ({
    default: m.AnalyticsTab,
  })),
)
const DashboardExportDialog = lazy(() =>
  import('@/modules/dashboard/components/DashboardExportDialog').then((m) => ({
    default: m.DashboardExportDialog,
  })),
)

export const Route = createFileRoute('/')({
  beforeLoad: () => requireAuth('/'),
  component: DashboardPage,
})

interface DashboardTabDefinition {
  key: DashboardTabKey
  permission: DashboardPermissionKey
  en: string
  ar: string
  icon: typeof Activity
}

const DASHBOARD_TABS: DashboardTabDefinition[] = [
  {
    key: 'overview',
    permission: 'dashboard.overview.view',
    en: 'Overview',
    ar: 'نظرة عامة',
    icon: Activity,
  },
  {
    key: 'products',
    permission: 'dashboard.products.view',
    en: 'Products',
    ar: 'المنتجات',
    icon: Package,
  },
  {
    key: 'inventory',
    permission: 'dashboard.inventory.view',
    en: 'Inventory',
    ar: 'المخزون',
    icon: Boxes,
  },
  {
    key: 'purchasing',
    permission: 'dashboard.purchasing.view',
    en: 'Purchasing',
    ar: 'المشتريات',
    icon: ShoppingCart,
  },
  {
    key: 'receiving',
    permission: 'dashboard.receiving.view',
    en: 'Receiving',
    ar: 'الاستلام',
    icon: Truck,
  },
  {
    key: 'pos',
    permission: 'dashboard.pos.view',
    en: 'POS',
    ar: 'نقاط البيع',
    icon: Store,
  },
  {
    key: 'shifts',
    permission: 'dashboard.shifts.view',
    en: 'Shifts',
    ar: 'الورديات',
    icon: Users,
  },
  {
    key: 'stock-count',
    permission: 'dashboard.stock_count.view',
    en: 'Stock Count',
    ar: 'الجرد',
    icon: ClipboardCheck,
  },
  {
    key: 'transfers',
    permission: 'dashboard.transfers.view',
    en: 'Transfers',
    ar: 'التحويلات',
    icon: ArrowLeftRight,
  },
  {
    key: 'notifications',
    permission: 'dashboard.notifications.view',
    en: 'Notifications',
    ar: 'الإشعارات',
    icon: Bell,
  },
  {
    key: 'analytics',
    permission: 'dashboard.analytics.view',
    en: 'Analytics',
    ar: 'التحليلات',
    icon: TrendingUp,
  },
]

function DashboardPage() {
  const { isRtl } = useLanguage()
  const {
    activeTab,
    activeSubView,
    branchId,
    warehouseId,
    exportDialogOpen,
    setActiveTab,
    setBranchId,
    setWarehouseId,
    hydrateFromSearchParams,
  } = useDashboardFilterStore()
  const hydratedRef = useRef(false)

  useEffect(() => {
    if (hydratedRef.current || typeof window === 'undefined') return
    hydratedRef.current = true
    if (window.location.search) {
      hydrateFromSearchParams(new URLSearchParams(window.location.search))
    }
  }, [hydrateFromSearchParams])

  const permissionsQ = useDashboardPermissions()
  const authMeta = permissionsQ.data

  // Clamp URL-hydrated branch/warehouse against authorized scope once authMeta loads
  useEffect(() => {
    if (!authMeta || authMeta.scope.is_unrestricted) return
    if (branchId && !authMeta.scope.allowed_branch_ids.includes(branchId)) {
      setBranchId('')
    }
    if (warehouseId && !authMeta.scope.allowed_warehouse_ids.includes(warehouseId)) {
      setWarehouseId('')
    }
  }, [authMeta, branchId, warehouseId, setBranchId, setWarehouseId])

  // Mount tab-scoped, 500ms-debounced Supabase Realtime invalidation subscription
  useDashboardRealtime(activeTab, authMeta)

  const canViewDashboard = Boolean(authMeta?.permissions['dashboard.view'])
  const canViewNotifications = Boolean(authMeta?.permissions['dashboard.notifications.view'])

  const notifBadgeQ = useDashboardQuery<NotificationsSummaryDTO>(
    ['dashboard', 'notifications', 'summary'],
    '/api/dashboard/notifications/summary',
    undefined,
    canViewDashboard && canViewNotifications,
    { keepPrevious: true },
  )
  const unreadCount = Number(notifBadgeQ.data?.data?.unread_count ?? 0)

  const allowedTabs = useMemo(() => {
    if (!authMeta) return []
    return DASHBOARD_TABS.filter((tab) => {
      if (tab.key === 'overview') {
        return Boolean(
          authMeta.permissions['dashboard.overview.view'] ||
            authMeta.permissions['dashboard.kpis.view'],
        )
      }
      return Boolean(authMeta.permissions[tab.permission])
    })
  }, [authMeta])

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.some((t) => t.key === activeTab)) {
      setActiveTab(allowedTabs[0].key)
    }
  }, [allowedTabs, activeTab, setActiveTab])

  const resolvedTab = allowedTabs.some((t) => t.key === activeTab)
    ? activeTab
    : (allowedTabs[0]?.key ?? 'overview')

  // Mirror active navigation & scope params back to URL without triggering router reload
  useEffect(() => {
    if (!hydratedRef.current || typeof window === 'undefined' || !authMeta) {
      return
    }
    const sp = new URLSearchParams()
    if (resolvedTab && resolvedTab !== 'overview') sp.set('tab', resolvedTab)
    if (activeSubView) sp.set('view', activeSubView)
    if (branchId) sp.set('branch_id', branchId)
    if (warehouseId) sp.set('warehouse_id', warehouseId)
    const nextQs = sp.toString()
    const nextUrl = `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}`
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.replaceState(null, '', nextUrl)
    }
  }, [resolvedTab, activeSubView, branchId, warehouseId, authMeta])

  if (permissionsQ.isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[60dvh] items-center justify-center gap-2 text-sm text-muted-foreground"
      >
        <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />
        <span>
          {isRtl
            ? 'جارٍ التحقق من صلاحيات لوحة العمليات...'
            : 'Loading Company Operations Dashboard...'}
        </span>
      </div>
    )
  }

  if (permissionsQ.isError || !authMeta) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <DashboardDeniedCard
          titleEn="Unable to Initialize Dashboard"
          titleAr="تعذر تهيئة لوحة العمليات"
        />
      </div>
    )
  }

  if (!canViewDashboard) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <DashboardDeniedCard permission="dashboard.view" />
      </div>
    )
  }

  const renderActiveTab = () => {
    switch (resolvedTab) {
      case 'overview':
        return <OverviewTab authMeta={authMeta} />
      case 'products':
        return <ProductsTab authMeta={authMeta} />
      case 'inventory':
        return <InventoryTab authMeta={authMeta} />
      case 'purchasing':
        return <PurchasingTab authMeta={authMeta} />
      case 'receiving':
        return <ReceivingTab authMeta={authMeta} />
      case 'pos':
        return <PosTab authMeta={authMeta} />
      case 'shifts':
        return <ShiftsTab authMeta={authMeta} />
      case 'stock-count':
        return <StockCountTab authMeta={authMeta} />
      case 'transfers':
        return <TransfersTab authMeta={authMeta} />
      case 'notifications':
        return <NotificationsTab authMeta={authMeta} />
      case 'analytics':
        return <AnalyticsTab authMeta={authMeta} />
      default:
        return <OverviewTab authMeta={authMeta} />
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="apple-display text-2xl font-semibold text-foreground md:text-3xl">
              {isRtl ? 'لوحة عمليات الشركة المباشرة' : 'Company Operations Dashboard'}
            </h1>
            <AirtableBadge variant="emerald" dot>
              <span className="inline-flex items-center gap-1">
                <Radio className="h-3 w-3" aria-hidden="true" />
                {isRtl ? 'بيانات حية' : 'Live Telemetry'}
              </span>
            </AirtableBadge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
            {isRtl
              ? 'مراقبة فورية ومؤمنة بالصلاحيات للمخزون والمشتريات ونقاط البيع والورديات والجرد والتحويلات والتحليلات.'
              : 'Real-time, role- and scope-authorized operational workspace across Inventory, Purchasing, POS, Shifts, Stock Counts, Transfers, Notifications, and Analytics.'}
          </p>
        </div>
      </div>

      {/* Scope-Aware Filter, Layout Customization & Audited Export Bar */}
      <DashboardFilterBar authMeta={authMeta} />

      {/* 11 Permission-Gated Operational Tabs (Lazy-Loaded Per Active Tab) */}
      {allowedTabs.length === 0 ? (
        <DashboardDeniedCard
          titleEn="No Operational Tabs Assigned"
          titleAr="لا توجد أقسام مفعلة لحسابك"
        />
      ) : (
        <Tabs
          value={resolvedTab}
          onValueChange={(val) => setActiveTab(val as DashboardTabKey)}
          className="space-y-4"
        >
          <div className="overflow-x-auto pb-1">
            <TabsList className="inline-flex h-auto w-max min-w-full justify-start gap-1 rounded-full border border-border bg-secondary/80 p-1">
              {allowedTabs.map((tab) => {
                const Icon = tab.icon
                return (
                  <TabsTrigger
                    key={tab.key}
                    value={tab.key}
                    className="gap-1.5 rounded-full px-3.5 py-1.5 text-xs data-[state=active]:bg-card dark:data-[state=active]:bg-surface-elevated data-[state=active]:text-primary-text"
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isRtl ? tab.ar : tab.en}</span>
                    {tab.key === 'notifications' && unreadCount > 0 && (
                      <span className="ms-1 rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-bold leading-none text-destructive-foreground">
                        {unreadCount}
                      </span>
                    )}
                  </TabsTrigger>
                )
              })}
            </TabsList>
          </div>

          <motion.div
            key={resolvedTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            <TabsContent value={resolvedTab} className="mt-0">
              <Suspense fallback={<DashboardTabSkeleton />}>{renderActiveTab()}</Suspense>
            </TabsContent>
          </motion.div>
        </Tabs>
      )}

      {/* Lazy Audited Export Dialog */}
      {authMeta.permissions['dashboard.export'] && exportDialogOpen && (
        <Suspense fallback={null}>
          <DashboardExportDialog authMeta={authMeta} />
        </Suspense>
      )}
    </div>
  )
}
