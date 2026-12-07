import { useEffect, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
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
} from "lucide-react";
import AirtableBadge from "@/components/design-system/AirtableBadge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { DashboardDeniedCard } from "@/modules/dashboard/components/DashboardEmptyOrDenied";
import { DashboardExportDialog } from "@/modules/dashboard/components/DashboardExportDialog";
import { DashboardFilterBar } from "@/modules/dashboard/components/DashboardFilterBar";
import { AnalyticsTab } from "@/modules/dashboard/components/tabs/AnalyticsTab";
import { InventoryTab } from "@/modules/dashboard/components/tabs/InventoryTab";
import { NotificationsTab } from "@/modules/dashboard/components/tabs/NotificationsTab";
import { OverviewTab } from "@/modules/dashboard/components/tabs/OverviewTab";
import { PosTab } from "@/modules/dashboard/components/tabs/PosTab";
import { ProductsTab } from "@/modules/dashboard/components/tabs/ProductsTab";
import { PurchasingTab } from "@/modules/dashboard/components/tabs/PurchasingTab";
import { ReceivingTab } from "@/modules/dashboard/components/tabs/ReceivingTab";
import { ShiftsTab } from "@/modules/dashboard/components/tabs/ShiftsTab";
import { StockCountTab } from "@/modules/dashboard/components/tabs/StockCountTab";
import { TransfersTab } from "@/modules/dashboard/components/tabs/TransfersTab";
import {
  useDashboardPermissions,
  useDashboardQuery,
} from "@/modules/dashboard/hooks/useDashboardApi";
import {
  useDashboardRealtime,
  type DashboardTabKey,
} from "@/modules/dashboard/realtime/useDashboardRealtime";
import { useDashboardFilterStore } from "@/modules/dashboard/stores/dashboard-filter.store";
import type { DashboardPermissionKey } from "@/modules/dashboard/types/dashboard.types";
import { requireAuth } from "@/modules/rbac/utils/route-guards";

export const Route = createFileRoute("/")({
  beforeLoad: () => requireAuth("/"),
  component: DashboardPage,
});

interface DashboardTabDefinition {
  key: DashboardTabKey;
  permission: DashboardPermissionKey;
  en: string;
  ar: string;
  icon: typeof Activity;
}

const DASHBOARD_TABS: DashboardTabDefinition[] = [
  {
    key: "overview",
    permission: "dashboard.overview.view",
    en: "Overview",
    ar: "نظرة عامة",
    icon: Activity,
  },
  {
    key: "products",
    permission: "dashboard.products.view",
    en: "Products",
    ar: "المنتجات",
    icon: Package,
  },
  {
    key: "inventory",
    permission: "dashboard.inventory.view",
    en: "Inventory",
    ar: "المخزون",
    icon: Boxes,
  },
  {
    key: "purchasing",
    permission: "dashboard.purchasing.view",
    en: "Purchasing",
    ar: "المشتريات",
    icon: ShoppingCart,
  },
  {
    key: "receiving",
    permission: "dashboard.receiving.view",
    en: "Receiving",
    ar: "الاستلام",
    icon: Truck,
  },
  {
    key: "pos",
    permission: "dashboard.pos.view",
    en: "POS",
    ar: "نقاط البيع",
    icon: Store,
  },
  {
    key: "shifts",
    permission: "dashboard.shifts.view",
    en: "Shifts",
    ar: "الورديات",
    icon: Users,
  },
  {
    key: "stock-count",
    permission: "dashboard.stock_count.view",
    en: "Stock Count",
    ar: "الجرد",
    icon: ClipboardCheck,
  },
  {
    key: "transfers",
    permission: "dashboard.transfers.view",
    en: "Transfers",
    ar: "التحويلات",
    icon: ArrowLeftRight,
  },
  {
    key: "notifications",
    permission: "dashboard.notifications.view",
    en: "Notifications",
    ar: "الإشعارات",
    icon: Bell,
  },
  {
    key: "analytics",
    permission: "dashboard.analytics.view",
    en: "Analytics",
    ar: "التحليلات",
    icon: TrendingUp,
  },
];

function DashboardPage() {
  const { isRtl } = useLanguage();
  const { activeTab, setActiveTab } = useDashboardFilterStore();
  const permissionsQ = useDashboardPermissions();
  const authMeta = permissionsQ.data;

  // Mount tab-scoped, 500ms-debounced Supabase Realtime invalidation subscription
  useDashboardRealtime(activeTab, authMeta);

  const canViewDashboard = Boolean(authMeta?.permissions["dashboard.view"]);
  const canViewNotifications = Boolean(
    authMeta?.permissions["dashboard.notifications.view"],
  );

  const notifBadgeQ = useDashboardQuery<{ unread_count?: number }>(
    ["dashboard", "notifications", "summary"],
    "/api/dashboard/notifications/summary",
    undefined,
    canViewDashboard && canViewNotifications,
  );
  const unreadCount = Number(notifBadgeQ.data?.data?.unread_count ?? 0);

  const allowedTabs = useMemo(() => {
    if (!authMeta) return [];
    return DASHBOARD_TABS.filter((tab) =>
      Boolean(authMeta.permissions[tab.permission]),
    );
  }, [authMeta]);

  useEffect(() => {
    if (
      allowedTabs.length > 0 &&
      !allowedTabs.some((t) => t.key === activeTab)
    ) {
      setActiveTab(allowedTabs[0].key);
    }
  }, [allowedTabs, activeTab, setActiveTab]);

  if (permissionsQ.isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary-text" />
        <span>
          {isRtl
            ? "جارٍ التحقق من صلاحيات لوحة العمليات..."
            : "Loading Company Operations Dashboard..."}
        </span>
      </div>
    );
  }

  if (permissionsQ.isError || !authMeta) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <DashboardDeniedCard
          titleEn="Unable to Initialize Dashboard"
          titleAr="تعذر تهيئة لوحة العمليات"
        />
      </div>
    );
  }

  if (!canViewDashboard) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <DashboardDeniedCard permission="dashboard.view" />
      </div>
    );
  }

  const resolvedTab = allowedTabs.some((t) => t.key === activeTab)
    ? activeTab
    : (allowedTabs[0]?.key ?? "overview");

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="apple-display text-2xl font-semibold text-foreground md:text-3xl">
              {isRtl
                ? "لوحة عمليات الشركة المباشرة"
                : "Company Operations Dashboard"}
            </h1>
            <AirtableBadge variant="emerald" dot>
              <span className="inline-flex items-center gap-1">
                <Radio className="h-3 w-3" />
                {isRtl ? "بيانات حية" : "Live Telemetry"}
              </span>
            </AirtableBadge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {isRtl
              ? "مراقبة فورية ومؤمنة بالصلاحيات للمخزون والمشتريات ونقاط البيع والورديات والجرد والتحويلات والتحليلات."
              : "Real-time, role- and scope-authorized operational workspace across Inventory, Purchasing, POS, Shifts, Stock Counts, Transfers, Notifications, and Analytics."}
          </p>
        </div>
      </div>

      {/* Scope-Aware Filter, Layout Customization & Audited Export Bar */}
      <DashboardFilterBar authMeta={authMeta} />

      {/* 11 Permission-Gated Operational Tabs */}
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
                const Icon = tab.icon;
                return (
                  <TabsTrigger
                    key={tab.key}
                    value={tab.key}
                    className="gap-1.5 rounded-full px-3.5 py-1.5 text-xs data-[state=active]:bg-card dark:data-[state=active]:bg-surface-elevated data-[state=active]:text-primary-text"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{isRtl ? tab.ar : tab.en}</span>
                    {tab.key === "notifications" && unreadCount > 0 && (
                      <span className="ml-1 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                        {unreadCount}
                      </span>
                    )}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>

          <motion.div
            key={resolvedTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            <TabsContent value="overview" className="mt-0">
              <OverviewTab authMeta={authMeta} />
            </TabsContent>
            <TabsContent value="products" className="mt-0">
              <ProductsTab authMeta={authMeta} />
            </TabsContent>
            <TabsContent value="inventory" className="mt-0">
              <InventoryTab authMeta={authMeta} />
            </TabsContent>
            <TabsContent value="purchasing" className="mt-0">
              <PurchasingTab authMeta={authMeta} />
            </TabsContent>
            <TabsContent value="receiving" className="mt-0">
              <ReceivingTab authMeta={authMeta} />
            </TabsContent>
            <TabsContent value="pos" className="mt-0">
              <PosTab authMeta={authMeta} />
            </TabsContent>
            <TabsContent value="shifts" className="mt-0">
              <ShiftsTab authMeta={authMeta} />
            </TabsContent>
            <TabsContent value="stock-count" className="mt-0">
              <StockCountTab authMeta={authMeta} />
            </TabsContent>
            <TabsContent value="transfers" className="mt-0">
              <TransfersTab authMeta={authMeta} />
            </TabsContent>
            <TabsContent value="notifications" className="mt-0">
              <NotificationsTab authMeta={authMeta} />
            </TabsContent>
            <TabsContent value="analytics" className="mt-0">
              <AnalyticsTab authMeta={authMeta} />
            </TabsContent>
          </motion.div>
        </Tabs>
      )}

      {/* Audited Export Dialog */}
      {authMeta.permissions["dashboard.export"] && (
        <DashboardExportDialog authMeta={authMeta} />
      )}
    </div>
  );
}
