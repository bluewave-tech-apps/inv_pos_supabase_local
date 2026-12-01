import React, { useState, useEffect } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  Boxes,
  Truck,
  Users,
  Store,
  UtensilsCrossed,
  ChefHat,
  Grid3X3,
  CalendarDays,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Settings,
  X,
  Radio,
  Database,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  FolderTree,
  Globe,
  Building2,
  Warehouse,
  Scale,
  Coins,
  LayoutGrid,
  Package,
  Barcode,
  ArrowRightLeft,
  Bookmark,
  History,
  GitBranch,
  ShoppingBag,
  Receipt,
  TrendingUp,
  LayoutDashboard,
  Plus,
  Tag,
  Ticket,
  Play,
  FileText,
  RotateCcw,
  BadgePercent,
  Sliders,
  Monitor,
  Calculator,
  Clock,
  Printer,
  CreditCard,
  LogIn,
  WifiOff,
  PauseCircle,
  GitMerge,
  Upload,
  ClipboardList,
  Navigation,
  Send,
  PackageCheck,
  Box,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/stores/ui.store";
import { useAuthorization } from "@/modules/rbac/hooks/useAuthorization";
import { useSecurityRealtimeListener } from "@/modules/rbac/services/realtime-invalidation";

interface AppSidebarProps {
  isCollapsed?: boolean;
  isMobileOpen?: boolean;
  onToggleCollapse?: () => void;
  onCloseMobile?: () => void;
}

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ElementType;
  badge?: string;
  requiredPermission?: string;
  anyRequiredPermissions?: string[];
  quickAction?: {
    to: string;
    icon: React.ElementType;
    tooltipKey: string;
    requiredPermission?: string;
    anyRequiredPermissions?: string[];
  };
}

interface NavSection {
  titleKey: string;
  items: NavItem[];
}

interface SecuritySubItem {
  to: string;
  labelKey: string;
  icon: React.ElementType;
  requiredPermission: string;
  badge?: string;
}

export function AppSidebar({
  isCollapsed: propIsCollapsed,
  isMobileOpen: propIsMobileOpen,
  onToggleCollapse: propOnToggleCollapse,
  onCloseMobile: propOnCloseMobile,
}: AppSidebarProps = {}) {
  const uiStore = useUIStore();
  const isCollapsed = propIsCollapsed ?? uiStore.isSidebarCollapsed;
  const isMobileOpen = propIsMobileOpen ?? uiStore.isMobileSidebarOpen;
  const onToggleCollapse =
    propOnToggleCollapse ?? uiStore.toggleSidebarCollapse;
  const onCloseMobile =
    propOnCloseMobile ?? (() => uiStore.setMobileSidebarOpen(false));

  const { t } = useTranslation();
  const { isRtl } = useLanguage();
  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;

  const {
    profile,
    hasPermission,
    hasAnyPermission,
    isLoading: isAuthLoading,
  } = useAuthorization();
  useSecurityRealtimeListener();

  const isSuperAdmin =
    profile?.effectivePermissions?.includes("*") ||
    profile?.effectivePermissions?.includes("system.super_admin") ||
    (profile?.roles || []).some((r) => r.roleKey === "super_admin");

  const [isSecurityExpanded, setIsSecurityExpanded] = useState(false);
  const [isPosExpanded, setIsPosExpanded] = useState(
    currentPath.startsWith("/pos"),
  );

  // Auto-expand Settings & Security group when active route matches
  useEffect(() => {
    if (currentPath.startsWith("/settings/security")) {
      setIsSecurityExpanded(true);
    }
  }, [currentPath]);

  // Auto-expand Point of Sale (POS) module when active route matches
  useEffect(() => {
    if (currentPath.startsWith("/pos")) {
      setIsPosExpanded(true);
    }
  }, [currentPath]);

  // Point of Sale (POS) 19 primary nav-visible screens grouped into Operations & Administration
  const posOpsNavItems: NavItem[] = [
    {
      to: "/pos",
      labelKey: "nav.posWorkspace",
      icon: Monitor,
      requiredPermission: "pos.sale.create",
    },
    {
      to: "/pos/login",
      labelKey: "nav.posLogin",
      icon: LogIn,
      requiredPermission: "pos.terminal.view",
    },
    {
      to: "/pos/sessions",
      labelKey: "nav.posSessions",
      icon: Clock,
      requiredPermission: "pos.session.view",
    },
    {
      to: "/pos/suspended-carts",
      labelKey: "nav.posSuspendedCarts",
      icon: PauseCircle,
      requiredPermission: "pos.cart.resume",
    },
    {
      to: "/pos/returns",
      labelKey: "nav.posReturns",
      icon: RotateCcw,
      requiredPermission: "pos.return.create",
    },
    {
      to: "/pos/history",
      labelKey: "nav.posHistory",
      icon: History,
      requiredPermission: "pos.sale.history.view",
    },
    {
      to: "/pos/offline-queue",
      labelKey: "nav.posOfflineQueue",
      icon: WifiOff,
      requiredPermission: "pos.offline.queue.view",
    },
  ];

  const posAdminNavItems: NavItem[] = [
    {
      to: "/pos/admin",
      labelKey: "nav.posAdminDashboard",
      icon: LayoutDashboard,
      requiredPermission: "pos.admin.view",
    },
    {
      to: "/pos/admin/terminals",
      labelKey: "nav.posTerminals",
      icon: Monitor,
      requiredPermission: "pos.terminal.view",
    },
    {
      to: "/pos/admin/registers",
      labelKey: "nav.posRegisters",
      icon: Calculator,
      requiredPermission: "pos.register.view",
    },
    {
      to: "/pos/admin/register-sessions",
      labelKey: "nav.posRegisterSessions",
      icon: Clock,
      requiredPermission: "pos.register_session.view",
    },
    {
      to: "/pos/admin/approvals",
      labelKey: "nav.posApprovals",
      icon: ShieldCheck,
      requiredPermission: "pos.approval.view",
    },
    {
      to: "/pos/admin/devices",
      labelKey: "nav.posDevices",
      icon: Printer,
      requiredPermission: "pos.device.view",
    },
    {
      to: "/pos/admin/payment-methods",
      labelKey: "nav.posPaymentMethods",
      icon: CreditCard,
      requiredPermission: "pos.payment_method.view",
    },
    {
      to: "/pos/admin/roles",
      labelKey: "nav.posRoles",
      icon: KeyRound,
      requiredPermission: "pos.admin.roles.view",
    },
    {
      to: "/pos/admin/settings/general",
      labelKey: "nav.posSettings",
      icon: Settings,
      requiredPermission: "pos.settings.view",
    },
    {
      to: "/pos/admin/reports",
      labelKey: "nav.posReports",
      icon: TrendingUp,
      requiredPermission: "pos.reports.view",
    },
    {
      to: "/pos/admin/employee-performance",
      labelKey: "nav.posEmployeePerformance",
      icon: Users,
      requiredPermission: "pos.reports.performance.view",
    },
    {
      to: "/pos/admin/audit-logs",
      labelKey: "nav.posAuditLogs",
      icon: FileText,
      requiredPermission: "pos.admin.audit.view",
    },
  ];

  const filterByPermission = (items: NavItem[]) =>
    items.filter((item) => {
      if (!item.requiredPermission) return true;
      if (isAuthLoading) return true;
      return isSuperAdmin || hasPermission(item.requiredPermission);
    });

  const allowedPosOpsItems = filterByPermission(posOpsNavItems);
  const allowedPosAdminItems = filterByPermission(posAdminNavItems);
  const totalAllowedPosItems =
    allowedPosOpsItems.length + allowedPosAdminItems.length;

  // Granular Security Sub-items for Enterprise RBAC
  const securitySubItems: SecuritySubItem[] = [
    {
      to: "/settings/security",
      labelKey: "nav.security",
      icon: ShieldCheck,
      requiredPermission: "security.overview.view",
    },
    {
      to: "/settings/security/role-matrix",
      labelKey: "nav.roleMatrix",
      icon: Grid3X3,
      requiredPermission: "security.matrix.view",
    },
    {
      to: "/settings/security/roles",
      labelKey: "nav.roles",
      icon: KeyRound,
      requiredPermission: "security.roles.view",
    },
    {
      to: "/settings/security/permissions",
      labelKey: "nav.permissions",
      icon: KeyRound,
      requiredPermission: "security.permissions.view",
    },
    {
      to: "/settings/security/assignments",
      labelKey: "nav.assignments",
      icon: Users,
      requiredPermission: "security.assignments.view",
    },
    {
      to: "/settings/security/overrides",
      labelKey: "nav.overrides",
      icon: ShieldAlert,
      requiredPermission: "security.overrides.view",
    },
    {
      to: "/settings/security/approval-policies",
      labelKey: "nav.approvalPolicies",
      icon: Scale,
      requiredPermission: "security.approval_policies.view",
    },
    {
      to: "/settings/security/audit-logs",
      labelKey: "nav.auditLogs",
      icon: Activity,
      requiredPermission: "security.audit_logs.view",
    },
    {
      to: "/settings/security/modules",
      labelKey: "nav.modules",
      icon: Layers,
      requiredPermission: "security.modules.view",
    },
    {
      to: "/settings/security/screens",
      labelKey: "nav.screens",
      icon: LayoutGrid,
      requiredPermission: "security.screens.view",
    },
  ];

  const isSettingsExpandedDefault =
    currentPath.startsWith("/settings") || currentPath.startsWith("/admin");
  const [isSettingsExpanded, setIsSettingsExpanded] = useState(
    isSettingsExpandedDefault,
  );

  useEffect(() => {
    if (
      currentPath.startsWith("/settings") ||
      currentPath.startsWith("/admin")
    ) {
      setIsSettingsExpanded(true);
    }
  }, [currentPath]);

  // Security items strictly visible to super_admin
  const allowedSecurityItems = isSuperAdmin ? securitySubItems : [];

  const navSections: NavSection[] = [
    {
      titleKey: "nav.sectionCore",
      items: [{ to: "/", labelKey: "nav.dashboard", icon: Activity }],
    },
    {
      titleKey: "nav.sectionInventory",
      items: [
        {
          to: "/products",
          labelKey: "nav.products",
          icon: Package,
          requiredPermission: "products.product.view",
        },
        { to: "/inventory", labelKey: "nav.inventory", icon: Boxes },
        {
          to: "/inventory/batches",
          labelKey: "nav.batches",
          icon: Layers,
          requiredPermission: "inventory.items.view",
        },
        {
          to: "/inventory/serials",
          labelKey: "nav.serials",
          icon: Barcode,
          requiredPermission: "inventory.items.view",
        },
        {
          to: "/inventory/movements",
          labelKey: "nav.movements",
          icon: Truck,
          requiredPermission: "inventory.movements.view",
        },
        {
          to: "/inventory/count",
          labelKey: "nav.stockCount",
          icon: ClipboardList,
          requiredPermission: "inventory.count.view",
        },
      ],
    },
    {
      titleKey: "nav.sectionPriceLists",
      items: [
        {
          to: "/products/price-lists",
          labelKey: "nav.priceLists",
          icon: BadgePercent,
          requiredPermission: "products.price_list.view",
        },
        {
          to: "/products/price-lists/assignments",
          labelKey: "nav.priceListAssignments",
          icon: Layers,
          requiredPermission: "products.price_list.assignment.view",
        },
        {
          to: "/products/price-lists/preview",
          labelKey: "nav.priceListSimulator",
          icon: Sliders,
          requiredPermission: "products.pricing.preview",
        },
        {
          to: "/products/price-lists/settings",
          labelKey: "nav.priceListSettings",
          icon: Settings,
          requiredPermission: "products.pricing.settings.view",
        },
      ],
    },
    {
      titleKey: "nav.sectionStockBalance",
      items: [
        {
          to: "/stock-balance",
          labelKey: "nav.stockBalances",
          icon: Boxes,
          requiredPermission: "inventory.stock.view",
        },
        {
          to: "/stock-balance/transactions",
          labelKey: "nav.stockTransactions",
          icon: ArrowRightLeft,
          requiredPermission: "inventory.stock.view",
        },
        {
          to: "/stock-balance/reservations",
          labelKey: "nav.stockReservations",
          icon: Bookmark,
          requiredPermission: "inventory.stock.view",
        },
        {
          to: "/stock-balance/ledger",
          labelKey: "nav.stockLedger",
          icon: History,
          requiredPermission: "inventory.stock.view",
        },
        {
          to: "/stock-balance/reconciliation",
          labelKey: "nav.stockReconciliation",
          icon: Scale,
          requiredPermission: "inventory.stock.view",
        },
        {
          to: "/stock-balance/store-availability",
          labelKey: "nav.storeAvailability",
          icon: Store,
          requiredPermission: "inventory.stock.view",
        },
      ],
    },
    {
      titleKey: "nav.sectionPurchasing",
      items: [
        {
          to: "/purchasing/dashboard",
          labelKey: "nav.purchasingDashboard",
          icon: LayoutDashboard,
          requiredPermission: "purchasing.dashboard.view",
        },
        {
          to: "/purchasing/orders",
          labelKey: "nav.purchaseOrders",
          icon: Receipt,
          requiredPermission: "purchasing.order.view",
          quickAction: {
            to: "/purchasing/orders/create",
            icon: Plus,
            tooltipKey: "nav.createPurchaseOrder",
            requiredPermission: "purchasing.order.create",
          },
        },
        {
          to: "/purchasing/receipts",
          labelKey: "nav.goodsReceipts",
          icon: Truck,
          requiredPermission: "purchasing.receipt.view",
        },
        {
          to: "/purchasing/reports",
          labelKey: "nav.purchasingReports",
          icon: TrendingUp,
          requiredPermission: "purchasing.reports.view",
        },
      ],
    },
    {
      titleKey: "nav.sectionSales",
      items: [
        {
          to: "/sales",
          labelKey: "nav.salesDashboard",
          icon: TrendingUp,
          requiredPermission: "sales.reports.view",
        },
        {
          to: "/sales/orders",
          labelKey: "nav.salesOrders",
          icon: ShoppingBag,
          anyRequiredPermissions: ["sales.orders.view", "sales.order.view"],
          quickAction: {
            to: "/sales/orders/create",
            icon: Plus,
            tooltipKey: "nav.createSalesOrder",
            anyRequiredPermissions: ["sales.orders.create", "sales.order.create"],
          },
        },
        {
          to: "/sales/fulfillment",
          labelKey: "nav.salesFulfillment",
          icon: Package,
          requiredPermission: "sales.fulfillment.view",
        },
        {
          to: "/sales/invoices",
          labelKey: "nav.salesInvoices",
          icon: FileText,
          anyRequiredPermissions: [
            "sales.invoices.view",
            "sales.invoices.view_all",
            "sales.invoice.view",
          ],
        },
        {
          to: "/sales/credit",
          labelKey: "nav.salesCredit",
          icon: ShieldAlert,
          requiredPermission: "sales.credit.view",
        },
        {
          to: "/sales/settings",
          labelKey: "nav.salesSettings",
          icon: Settings,
          requiredPermission: "sales.settings.view",
        },
      ],
    },
    {
      titleKey: "nav.sectionFulfillment",
      items: [
        {
          to: "/fulfillment",
          labelKey: "nav.fulfillmentDashboard",
          icon: LayoutDashboard,
          anyRequiredPermissions: [
            "fulfillment_delivery.reports.view",
            "fulfillment_delivery.allocation.view",
            "fulfillment_delivery.shipments.view",
          ],
        },
        {
          to: "/fulfillment/allocation",
          labelKey: "nav.fulfillmentAllocation",
          icon: Layers,
          requiredPermission: "fulfillment_delivery.allocation.view",
        },
        {
          to: "/fulfillment/picking",
          labelKey: "nav.fulfillmentPicking",
          icon: PackageCheck,
          requiredPermission: "fulfillment_delivery.picking.view",
        },
        {
          to: "/fulfillment/packing",
          labelKey: "nav.fulfillmentPacking",
          icon: Box,
          requiredPermission: "fulfillment_delivery.packing.view",
        },
        {
          to: "/fulfillment/shipments",
          labelKey: "nav.fulfillmentShipments",
          icon: Truck,
          requiredPermission: "fulfillment_delivery.shipments.view",
        },
        {
          to: "/fulfillment/dispatch",
          labelKey: "nav.fulfillmentDispatch",
          icon: Send,
          requiredPermission: "fulfillment_delivery.shipments.manage",
        },
        {
          to: "/fulfillment/pickup",
          labelKey: "nav.fulfillmentPickup",
          icon: Store,
          requiredPermission: "fulfillment_delivery.pickup.view",
        },
        {
          to: "/fulfillment/tracking",
          labelKey: "nav.fulfillmentTracking",
          icon: Navigation,
          requiredPermission: "fulfillment_delivery.tracking.view",
        },
        {
          to: "/fulfillment/review",
          labelKey: "nav.fulfillmentReview",
          icon: ShieldCheck,
          requiredPermission: "fulfillment_delivery.review.view",
        },
        {
          to: "/fulfillment/exceptions",
          labelKey: "nav.fulfillmentExceptions",
          icon: AlertTriangle,
          requiredPermission: "fulfillment_delivery.exceptions.view",
        },
      ],
    },
    {
      titleKey: "nav.sectionCustomers",
      items: [
        {
          to: "/customers",
          labelKey: "nav.customersDirectory",
          icon: Users,
          requiredPermission: "customers.view",
          quickAction: {
            to: "/customers/create",
            icon: Plus,
            tooltipKey: "nav.createCustomer",
            requiredPermission: "customers.create",
          },
        },
        {
          to: "/customers/groups",
          labelKey: "nav.customerGroups",
          icon: FolderTree,
          requiredPermission: "customers.groups.view",
        },
        {
          to: "/customers/tags",
          labelKey: "nav.customerTags",
          icon: Tag,
          requiredPermission: "customers.tags.view",
        },
        {
          to: "/customers/credit",
          labelKey: "nav.customerCredit",
          icon: ShieldAlert,
          requiredPermission: "customers.credit.view",
        },
        {
          to: "/customers/credit-approvals",
          labelKey: "nav.customerCreditApprovals",
          icon: ShieldCheck,
          requiredPermission: "customers.credit.approve",
        },
        {
          to: "/customers/merge",
          labelKey: "nav.customerMerge",
          icon: GitMerge,
          requiredPermission: "customers.merge",
        },
        {
          to: "/customers/import-export",
          labelKey: "nav.customerImportExport",
          icon: Upload,
          requiredPermission: "customers.import",
        },
        {
          to: "/customers/reports",
          labelKey: "nav.customerReports",
          icon: TrendingUp,
          requiredPermission: "customers.reports.view",
        },
        {
          to: "/customers/settings",
          labelKey: "nav.customerSettings",
          icon: Settings,
          requiredPermission: "customers.settings.view",
        },
      ],
    },
    {
      titleKey: "nav.sectionTransactions",
      items: [
        {
          to: "/transactions",
          labelKey: "nav.transactionsHub",
          icon: ArrowRightLeft,
          requiredPermission: "transactions.transaction.view",
        },
        {
          to: "/transactions/reconciliation",
          labelKey: "nav.transactionsReconciliation",
          icon: ShieldCheck,
          requiredPermission: "transactions.reconciliation.view",
        },
      ],
    },
    {
      titleKey: "nav.sectionPromotions",
      items: [
        {
          to: "/promotions/dashboard",
          labelKey: "nav.promotionDashboard",
          icon: LayoutDashboard,
          requiredPermission: "promotions.dashboard.view",
        },
        {
          to: "/promotions",
          labelKey: "nav.promotions",
          icon: Tag,
          requiredPermission: "promotions.promotion.view",
          quickAction: {
            to: "/promotions/create",
            icon: Plus,
            tooltipKey: "nav.promotionCreate",
            requiredPermission: "promotions.promotion.create",
          },
        },
        {
          to: "/promotions/approvals",
          labelKey: "nav.promotionApprovals",
          icon: ShieldCheck,
          requiredPermission: "promotions.promotion.approve",
        },
        {
          to: "/promotions/simulator",
          labelKey: "nav.promotionSimulator",
          icon: Play,
          requiredPermission: "promotions.simulator.run",
        },
        {
          to: "/promotions/coupon-campaigns",
          labelKey: "nav.couponCampaigns",
          icon: Ticket,
          requiredPermission: "promotions.coupon_campaign.view",
        },
        {
          to: "/promotions/coupons",
          labelKey: "nav.coupons",
          icon: Barcode,
          requiredPermission: "promotions.coupon.view",
        },
        {
          to: "/promotions/reports",
          labelKey: "nav.promotionReports",
          icon: FileText,
          requiredPermission: "promotions.reports.view",
        },
        {
          to: "/promotions/audit-logs",
          labelKey: "nav.promotionAuditLogs",
          icon: History,
          requiredPermission: "promotions.audit_log.view",
        },
        {
          to: "/promotions/settings",
          labelKey: "nav.promotionSettings",
          icon: Settings,
          requiredPermission: "promotions.settings.view",
        },
      ],
    },
    {
      titleKey: "nav.sectionSalesChannels",
      items: [
        {
          to: "/sales-channels",
          labelKey: "nav.salesChannels",
          icon: Store,
          requiredPermission: "sales_channels.view",
          quickAction: {
            to: "/sales-channels/new",
            icon: Plus,
            tooltipKey: "nav.createSalesChannel",
            requiredPermission: "sales_channels.create",
          },
        },
        {
          to: "/sales-channels/reports",
          labelKey: "nav.salesChannelReports",
          icon: TrendingUp,
          requiredPermission: "sales_channels.reports.view",
        },
        {
          to: "/sales-channels/audit-logs",
          labelKey: "nav.salesChannelAuditLogs",
          icon: History,
          requiredPermission: "sales_channels.audit_logs.view",
        },
      ],
    },
    {
      titleKey: "nav.sectionRefunds",
      items: [
        {
          to: "/refunds",
          labelKey: "nav.refundsDashboard",
          icon: LayoutDashboard,
          requiredPermission: "refunds.request.view",
        },
        {
          to: "/refunds/list",
          labelKey: "nav.refundsRequests",
          icon: RotateCcw,
          requiredPermission: "refunds.request.view",
          quickAction: {
            to: "/refunds/new",
            icon: Plus,
            tooltipKey: "nav.refundsCreate",
            requiredPermission: "refunds.request.create",
          },
        },
        {
          to: "/refunds/reports",
          labelKey: "nav.refundsReports",
          icon: TrendingUp,
          requiredPermission: "refunds.reports.view",
        },
        {
          to: "/refunds/config",
          labelKey: "nav.refundsConfig",
          icon: Settings,
          requiredPermission: "refunds.config.manage_policies",
        },
      ],
    },
    {
      titleKey: "nav.sectionSuppliers",
      items: [
        {
          to: "/suppliers",
          labelKey: "nav.suppliers",
          icon: Truck,
          quickAction: {
            to: "/suppliers/new",
            icon: Plus,
            tooltipKey: "nav.createSupplier",
          },
        },
        {
          to: "/suppliers/reports",
          labelKey: "nav.supplierReports",
          icon: TrendingUp,
        },
      ],
    },
    {
      titleKey: "nav.sectionOrganization",
      items: [
        {
          to: "/lookups/organization/company",
          labelKey: "nav.lookupsCompany",
          icon: Building2,
          requiredPermission: "organization.company.view",
        },
        {
          to: "/lookups/organization/branches",
          labelKey: "nav.lookupsBranches",
          icon: GitBranch,
          requiredPermission: "organization.branch.view",
        },
        {
          to: "/lookups/organization/branch-types",
          labelKey: "nav.lookupsBranchTypes",
          icon: Layers,
          requiredPermission: "organization.branch.view",
        },
        {
          to: "/lookups/organization/departments",
          labelKey: "nav.lookupsDepartments",
          icon: FolderTree,
          requiredPermission: "organization.branch.view",
        },
        {
          to: "/lookups/organization/business-activities",
          labelKey: "nav.lookupsBusinessActivities",
          icon: Activity,
          requiredPermission: "organization.company.view",
        },
        {
          to: "/lookups/organization/stores",
          labelKey: "nav.lookupsStores",
          icon: Store,
          requiredPermission: "organization.store.view",
        },
        {
          to: "/lookups/organization/stores/approvals",
          labelKey: "nav.lookupsStoreApprovals",
          icon: Scale,
          requiredPermission: "organization.store.approve_assignment",
        },
      ],
    },
    {
      titleKey: "nav.sectionStaff",
      items: [
        {
          to: "/employees",
          labelKey: "nav.employees",
          icon: Users,
          requiredPermission: "employees.staff.view",
        },
        {
          to: "/employees/invite",
          labelKey: "nav.inviteStaff",
          icon: Users,
          requiredPermission: "employees.staff.invite",
        },
      ],
    },
    {
      titleKey: "nav.sectionLookups",
      items: [
        {
          to: "/lookups",
          labelKey: "nav.lookupsHub",
          icon: FolderTree,
          badge: "Hub",
        },
        {
          to: "/lookups/geography/countries",
          labelKey: "nav.lookupsGeography",
          icon: Globe,
        },
        {
          to: "/lookups/warehouse/warehouses",
          labelKey: "nav.lookupsWarehouse",
          icon: Warehouse,
        },
        {
          to: "/lookups/measurements/units",
          labelKey: "nav.lookupsMeasurements",
          icon: Scale,
        },
        {
          to: "/lookups/financial/currencies",
          labelKey: "nav.lookupsFinancial",
          icon: Coins,
        },
      ],
    },
    {
      titleKey: "nav.sectionSystem",
      items: [{ to: "/admin", labelKey: "nav.admin", icon: Settings }],
    },
  ];

  const filteredNavSections = navSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (!item.requiredPermission && !item.anyRequiredPermissions?.length) {
          return true;
        }
        if (isAuthLoading) return true;
        if (item.anyRequiredPermissions?.length) {
          return hasAnyPermission(item.anyRequiredPermissions);
        }
        return hasPermission(item.requiredPermission!);
      }),
    }))
    .filter((section) => section.items.length > 0);

  const isItemActive = (to: string) => {
    if (to === "/") return currentPath === "/";
    if (to === "/sales")
      return currentPath === "/sales" || currentPath === "/sales/";
    if (to === "/customers")
      return (
        currentPath === "/customers" ||
        currentPath === "/customers/" ||
        (currentPath.startsWith("/customers/") &&
          !currentPath.startsWith("/customers/groups") &&
          !currentPath.startsWith("/customers/tags") &&
          !currentPath.startsWith("/customers/credit") &&
          !currentPath.startsWith("/customers/merge") &&
          !currentPath.startsWith("/customers/import-export") &&
          !currentPath.startsWith("/customers/reports") &&
          !currentPath.startsWith("/customers/settings"))
      );
    if (to === "/customers/groups")
      return currentPath.startsWith("/customers/groups");
    if (to === "/customers/credit")
      return currentPath === "/customers/credit";
    if (to === "/transactions")
      return (
        currentPath === "/transactions" ||
        currentPath === "/transactions/" ||
        (currentPath.startsWith("/transactions/") &&
          !currentPath.startsWith("/transactions/reconciliation"))
      );
    if (to === "/pos")
      return (
        currentPath === "/pos" ||
        currentPath === "/pos/" ||
        currentPath.startsWith("/pos/terminal")
      );
    if (to === "/pos/admin")
      return currentPath === "/pos/admin" || currentPath === "/pos/admin/";
    if (to === "/pos/admin/settings/general")
      return currentPath.startsWith("/pos/admin/settings");
    if (to === "/stock-balance")
      return (
        currentPath === "/stock-balance" || currentPath === "/stock-balance/"
      );
    if (to === "/lookups")
      return currentPath === "/lookups" || currentPath === "/lookups/";
    if (to === "/lookups/organization/stores") {
      return (
        currentPath === "/lookups/organization/stores" ||
        (currentPath.startsWith("/lookups/organization/stores/") &&
          !currentPath.startsWith("/lookups/organization/stores/approvals"))
      );
    }
    if (to === "/suppliers") {
      return (
        currentPath === "/suppliers" ||
        (currentPath.startsWith("/suppliers/") &&
          !currentPath.startsWith("/suppliers/reports"))
      );
    }
    if (to === "/sales-channels") {
      return (
        currentPath === "/sales-channels" ||
        (currentPath.startsWith("/sales-channels/") &&
          !currentPath.startsWith("/sales-channels/reports") &&
          !currentPath.startsWith("/sales-channels/audit-logs"))
      );
    }
    if (to === "/refunds") {
      return currentPath === "/refunds" || currentPath === "/refunds/";
    }
    if (to === "/refunds/list") {
      return (
        currentPath === "/refunds/list" ||
        (currentPath.startsWith("/refunds/") &&
          !currentPath.startsWith("/refunds/reports") &&
          !currentPath.startsWith("/refunds/config"))
      );
    }
    if (to === "/products/price-lists") {
      return (
        currentPath === "/products/price-lists" ||
        currentPath === "/products/price-lists/" ||
        (currentPath.startsWith("/products/price-lists/") &&
          !currentPath.startsWith("/products/price-lists/assignments") &&
          !currentPath.startsWith("/products/price-lists/preview") &&
          !currentPath.startsWith("/products/price-lists/settings"))
      );
    }
    if (to.startsWith("/lookups/geography"))
      return currentPath.startsWith("/lookups/geography");
    if (to.startsWith("/lookups/warehouse"))
      return currentPath.startsWith("/lookups/warehouse");
    if (to.startsWith("/lookups/measurements"))
      return currentPath.startsWith("/lookups/measurements");
    if (to.startsWith("/lookups/financial"))
      return currentPath.startsWith("/lookups/financial");
    return currentPath.startsWith(to);
  };

  const renderNavContent = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between overflow-y-auto overflow-x-hidden p-3 scrollbar-thin">
      {/* Brand Header */}
      <div className="space-y-4">
        <div
          className={cn(
            "flex items-center gap-3 px-1 py-2",
            isCollapsed && !isMobile ? "justify-center" : "justify-between",
          )}
        >
          <Link
            to="/"
            onClick={onCloseMobile}
            className="flex items-center gap-2.5"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-slate-950 font-mono text-sm font-black shadow-md transition-transform hover:scale-105">
              CK
            </div>
            {(!isCollapsed || isMobile) && (
              <div className="flex flex-col">
                <span className="text-xs font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                  {t("app.name")}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-widest text-amber-600 dark:text-amber-400 font-semibold">
                  {t("app.sub")}
                </span>
              </div>
            )}
          </Link>

          {isMobile && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onCloseMobile}
              className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Navigation Sections */}
        <nav className="space-y-4 pt-1">
          {filteredNavSections.map((section, idx) => (
            <React.Fragment key={idx}>
              <div className="space-y-1">
                {(!isCollapsed || isMobile) && (
                  <div className="px-2 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {t(section.titleKey)}
                  </div>
                )}

                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const active = isItemActive(item.to);
                    const Icon = item.icon;
                    const hasQuickAction =
                      Boolean(item.quickAction) &&
                      ((!item.quickAction?.requiredPermission &&
                        !item.quickAction?.anyRequiredPermissions?.length) ||
                        isAuthLoading ||
                        (item.quickAction?.anyRequiredPermissions?.length
                          ? hasAnyPermission(
                              item.quickAction.anyRequiredPermissions,
                            )
                          : hasPermission(
                              item.quickAction!.requiredPermission!,
                            )));
                    const QuickActionIcon = item.quickAction?.icon;

                    const linkElement = (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onCloseMobile}
                        className={cn(
                          "group flex items-center rounded-md px-2.5 py-2 text-xs font-medium transition-all duration-150",
                          active
                            ? "bg-amber-400/15 text-amber-700 dark:text-amber-400 dark:bg-amber-400/10 border border-amber-400/40 dark:border-amber-400/30 shadow-sm font-semibold"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161d2c] hover:text-slate-900 dark:hover:text-slate-200 border border-transparent",
                          isCollapsed && !isMobile
                            ? "justify-center px-0"
                            : "justify-between",
                          (!isCollapsed || isMobile) && hasQuickAction
                            ? "pe-8"
                            : "",
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0 transition-colors",
                              active
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400/80",
                            )}
                          />
                          {(!isCollapsed || isMobile) && (
                            <span className="truncate">{t(item.labelKey)}</span>
                          )}
                        </div>

                        {(!isCollapsed || isMobile) && item.badge && (
                          <span className="rounded bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.2 font-mono text-[9px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );

                    if (isCollapsed && !isMobile) {
                      return (
                        <Tooltip key={item.to}>
                          <TooltipTrigger asChild>{linkElement}</TooltipTrigger>
                          <TooltipContent
                            side={isRtl ? "left" : "right"}
                            className="font-sans"
                          >
                            {t(item.labelKey)}
                          </TooltipContent>
                        </Tooltip>
                      );
                    }

                    if (hasQuickAction && item.quickAction && QuickActionIcon) {
                      return (
                        <div
                          key={item.to}
                          className="relative group/nav flex items-center"
                        >
                          <div className="flex-1 min-w-0">{linkElement}</div>
                          <div className="absolute end-1.5 flex items-center opacity-0 group-hover/nav:opacity-100 transition-opacity">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Link
                                  to={item.quickAction.to}
                                  onClick={onCloseMobile}
                                  className="flex h-5 w-5 items-center justify-center rounded bg-amber-500/10 hover:bg-amber-500 hover:text-slate-950 text-amber-600 dark:text-amber-400 transition-all border border-amber-500/20 shadow-xs"
                                >
                                  <QuickActionIcon className="h-3 w-3" />
                                </Link>
                              </TooltipTrigger>
                              <TooltipContent
                                side="top"
                                className="text-[10px] py-1 px-2 font-sans"
                              >
                                {t(item.quickAction.tooltipKey)}
                              </TooltipContent>
                            </Tooltip>
                          </div>
                        </div>
                      );
                    }

                    return linkElement;
                  })}
                </div>
              </div>
            </React.Fragment>
          ))}

          {/* Collapsible Point of Sale (POS) Module Section */}
          {totalAllowedPosItems > 0 && (
            <div className="space-y-1 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
              {(!isCollapsed || isMobile) && (
                <div className="px-2 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {t("nav.sectionPos", "Point of Sale (POS)")}
                </div>
              )}

              {isCollapsed && !isMobile ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      to={
                        (allowedPosOpsItems[0]?.to ||
                          allowedPosAdminItems[0]?.to ||
                          "/pos") as any
                      }
                      className={cn(
                        "group flex items-center justify-center rounded-md p-2 text-xs font-medium transition-all duration-150",
                        currentPath.startsWith("/pos")
                          ? "bg-amber-400/15 text-amber-600 dark:text-amber-400 border border-amber-400/40 shadow-sm"
                          : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161d2c] hover:text-slate-900 dark:hover:text-slate-200 border border-transparent",
                      )}
                    >
                      <Monitor className="h-4 w-4" />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent
                    side={isRtl ? "left" : "right"}
                    className="font-sans"
                  >
                    {t("nav.sectionPos", "Point of Sale (POS)")}
                  </TooltipContent>
                </Tooltip>
              ) : (
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setIsPosExpanded(!isPosExpanded)}
                    className={cn(
                      "group flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium transition-all duration-150",
                      currentPath.startsWith("/pos")
                        ? "bg-amber-400/15 text-amber-700 dark:text-amber-400 dark:bg-amber-400/10 border border-amber-400/40 dark:border-amber-400/30 shadow-sm font-semibold"
                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161d2c] hover:text-slate-900 dark:hover:text-slate-200 border border-transparent",
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Monitor
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          currentPath.startsWith("/pos")
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400/80",
                        )}
                      />
                      <span className="truncate">
                        {t("nav.sectionPos", "Point of Sale (POS)")}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.2 font-mono text-[9px] font-semibold text-amber-600 dark:text-amber-400">
                        {totalAllowedPosItems}
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-3.5 w-3.5 text-slate-400 transition-transform duration-200",
                          isPosExpanded && "rotate-180 text-amber-500",
                        )}
                      />
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isPosExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden pl-2.5 ml-2 border-l border-amber-500/30 dark:border-amber-400/20 space-y-2 pt-1.5"
                      >
                        {allowedPosOpsItems.length > 0 && (
                          <div className="space-y-0.5">
                            <div className="px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                              {t("nav.sectionPosOps", "POS Operations")}
                            </div>
                            {allowedPosOpsItems.map((posItem) => {
                              const active = isItemActive(posItem.to);
                              const PosIcon = posItem.icon;
                              return (
                                <Link
                                  key={posItem.to}
                                  to={posItem.to as any}
                                  onClick={onCloseMobile}
                                  className={cn(
                                    "group flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] font-medium transition-all duration-150",
                                    active
                                      ? "bg-amber-400/20 text-amber-800 dark:text-amber-300 font-semibold border-l-2 border-amber-500 pl-1.5"
                                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161d2c] hover:text-slate-900 dark:hover:text-slate-200",
                                  )}
                                >
                                  <PosIcon
                                    className={cn(
                                      "h-3.5 w-3.5 shrink-0 transition-colors",
                                      active
                                        ? "text-amber-600 dark:text-amber-400"
                                        : "text-slate-400 group-hover:text-amber-500",
                                    )}
                                  />
                                  <span className="truncate">
                                    {t(posItem.labelKey)}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        )}

                        {allowedPosAdminItems.length > 0 && (
                          <div className="space-y-0.5 pt-1 border-t border-slate-200/50 dark:border-slate-800/50">
                            <div className="px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                              {t("nav.sectionPosAdmin", "POS Administration")}
                            </div>
                            {allowedPosAdminItems.map((posItem) => {
                              const active = isItemActive(posItem.to);
                              const PosIcon = posItem.icon;
                              return (
                                <Link
                                  key={posItem.to}
                                  to={posItem.to as any}
                                  onClick={onCloseMobile}
                                  className={cn(
                                    "group flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] font-medium transition-all duration-150",
                                    active
                                      ? "bg-amber-400/20 text-amber-800 dark:text-amber-300 font-semibold border-l-2 border-amber-500 pl-1.5"
                                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161d2c] hover:text-slate-900 dark:hover:text-slate-200",
                                  )}
                                >
                                  <PosIcon
                                    className={cn(
                                      "h-3.5 w-3.5 shrink-0 transition-colors",
                                      active
                                        ? "text-amber-600 dark:text-amber-400"
                                        : "text-slate-400 group-hover:text-amber-500",
                                    )}
                                  />
                                  <span className="truncate">
                                    {t(posItem.labelKey)}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          )}

          {/* Dedicated Settings > Security Section strictly for Super Admin */}
          {isSuperAdmin && (
            <div className="space-y-1 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
              {(!isCollapsed || isMobile) && (
                <div className="px-2 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {t("nav.sectionSettings", "Settings")}
                </div>
              )}

              {isCollapsed && !isMobile ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      to="/settings/security"
                      className={cn(
                        "group flex items-center justify-center rounded-md p-2 text-xs font-medium transition-all duration-150",
                        currentPath.startsWith("/settings") ||
                          currentPath.startsWith("/admin")
                          ? "bg-amber-400/15 text-amber-600 dark:text-amber-400 border border-amber-400/40 shadow-sm"
                          : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161d2c] hover:text-slate-900 dark:hover:text-slate-200 border border-transparent",
                      )}
                    >
                      <Settings className="h-4 w-4" />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent
                    side={isRtl ? "left" : "right"}
                    className="font-sans"
                  >
                    Settings &bull; {t("nav.sectionSecurity")}
                  </TooltipContent>
                </Tooltip>
              ) : (
                <div className="space-y-0.5">
                  {/* Settings Parent Header */}
                  <button
                    type="button"
                    onClick={() => setIsSettingsExpanded(!isSettingsExpanded)}
                    className={cn(
                      "group flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium transition-all duration-150",
                      currentPath.startsWith("/settings") ||
                        currentPath.startsWith("/admin")
                        ? "bg-amber-400/15 text-amber-700 dark:text-amber-400 dark:bg-amber-400/10 border border-amber-400/40 dark:border-amber-400/30 shadow-sm font-semibold"
                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161d2c] hover:text-slate-900 dark:hover:text-slate-200 border border-transparent",
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <Settings
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          currentPath.startsWith("/settings") ||
                            currentPath.startsWith("/admin")
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400/80",
                        )}
                      />
                      <span className="truncate">
                        {t("nav.sectionSettings", "Settings")}
                      </span>
                    </div>

                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 text-slate-400 transition-transform duration-200",
                        isSettingsExpanded && "rotate-180 text-amber-500",
                      )}
                    />
                  </button>

                  {/* Settings Sub-hierarchy */}
                  <AnimatePresence initial={false}>
                    {isSettingsExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden pl-3 ml-2 border-l border-amber-500/30 dark:border-amber-400/20 space-y-1 pt-1"
                      >
                        {/* Nested Security & Access Control Trigger */}
                        <button
                          type="button"
                          onClick={() =>
                            setIsSecurityExpanded(!isSecurityExpanded)
                          }
                          className={cn(
                            "group flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium transition-all duration-150",
                            currentPath.startsWith("/settings/security")
                              ? "bg-amber-400/20 text-amber-800 dark:text-amber-300 font-semibold"
                              : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161d2c] hover:text-slate-900 dark:hover:text-slate-200",
                          )}
                        >
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                            <span className="truncate">
                              {t("nav.sectionSecurity", "Security")}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <span className="rounded bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.2 font-mono text-[9px] font-semibold text-amber-600 dark:text-amber-400">
                              {allowedSecurityItems.length}
                            </span>
                            <ChevronDown
                              className={cn(
                                "h-3 w-3 text-slate-400 transition-transform duration-200",
                                isSecurityExpanded &&
                                  "rotate-180 text-amber-500",
                              )}
                            />
                          </div>
                        </button>

                        {/* Expandable 10 Security & RBAC Sub-items */}
                        <AnimatePresence initial={false}>
                          {isSecurityExpanded && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: "auto" }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.2 }}
                              className="overflow-hidden pl-3 ml-1.5 border-l border-amber-500/20 space-y-0.5 pt-0.5"
                            >
                              {allowedSecurityItems.map((subItem) => {
                                const isSubActive = currentPath === subItem.to;
                                const SubIcon = subItem.icon;

                                return (
                                  <Link
                                    key={subItem.to}
                                    to={subItem.to}
                                    onClick={onCloseMobile}
                                    className={cn(
                                      "group flex items-center justify-between rounded-md px-2 py-1.5 text-[11px] font-medium transition-all duration-150",
                                      isSubActive
                                        ? "bg-amber-400/20 text-amber-800 dark:text-amber-300 font-semibold border-l-2 border-amber-500 pl-1.5"
                                        : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161d2c] hover:text-slate-900 dark:hover:text-slate-200",
                                    )}
                                  >
                                    <div className="flex items-center gap-2">
                                      <SubIcon
                                        className={cn(
                                          "h-3.5 w-3.5 shrink-0 transition-colors",
                                          isSubActive
                                            ? "text-amber-600 dark:text-amber-400"
                                            : "text-slate-400 group-hover:text-amber-500",
                                        )}
                                      />
                                      <span className="truncate">
                                        {t(subItem.labelKey)}
                                      </span>
                                    </div>
                                  </Link>
                                );
                              })}
                            </motion.div>
                          )}
                        </AnimatePresence>

                        {/* Admin Telemetry Link inside Settings */}
                        <Link
                          to="/admin"
                          onClick={onCloseMobile}
                          className={cn(
                            "group flex items-center justify-between rounded-md px-2 py-1.5 text-[11px] font-medium transition-all duration-150",
                            currentPath === "/admin"
                              ? "bg-amber-400/20 text-amber-800 dark:text-amber-300 font-semibold border-l-2 border-amber-500 pl-1.5"
                              : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#161d2c] hover:text-slate-900 dark:hover:text-slate-200",
                          )}
                        >
                          <div className="flex items-center gap-2">
                            <Activity className="h-3.5 w-3.5 text-slate-400 group-hover:text-amber-500 shrink-0" />
                            <span className="truncate">{t("nav.admin")}</span>
                          </div>
                        </Link>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          )}
        </nav>
      </div>

      {/* Bottom Telemetry & Status Badges */}
      <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#1e2638]">
        {!isCollapsed || isMobile ? (
          <div className="rounded-lg bg-slate-100 dark:bg-[#0b0e14]/90 p-2.5 border border-slate-200 dark:border-[#1e2638] space-y-2 font-mono text-[10px]">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Radio className="h-3 w-3 text-emerald-500 dark:text-emerald-400 animate-pulse" />
                <span>RUNTIME</span>
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                ACTIVE
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Database className="h-3 w-3 text-sky-500 dark:text-sky-400" />
                <span>DB: PG</span>
              </span>
              <span className="text-slate-600 dark:text-slate-400">:6543</span>
            </div>

            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Layers className="h-3 w-3 text-purple-500 dark:text-purple-400" />
                <span>SUPABASE</span>
              </span>
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                :8001
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 dark:bg-[#161d2c] border border-slate-200 dark:border-[#222d42] cursor-default">
                  <Radio className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400 animate-pulse" />
                </div>
              </TooltipTrigger>
              <TooltipContent side={isRtl ? "left" : "right"}>
                {t("app.localRuntime")}
              </TooltipContent>
            </Tooltip>
          </div>
        )}

        {/* Collapse toggle button at bottom for desktop */}
        {!isMobile && (
          <div className="flex items-center justify-center pt-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={onToggleCollapse}
              className={cn(
                "w-full text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-[#1a2334] text-xs font-mono",
                isCollapsed && "px-0 justify-center",
              )}
            >
              {isRtl ? (
                isCollapsed ? (
                  <ChevronLeft className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4 mr-1" />
                )
              ) : isCollapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4 mr-1" />
              )}
              {!isCollapsed && <span>{t("navbar.toggleSidebar")}</span>}
            </Button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <TooltipProvider delayDuration={200}>
      {/* Desktop Persistent Icon-Rail / Expanded Sidebar */}
      <aside
        className={cn(
          "hidden md:flex flex-col shrink-0 bg-white dark:bg-[#0f1420] transition-all duration-300 ease-in-out z-30 sticky top-0 h-screen",
          isRtl
            ? "border-l border-slate-200 dark:border-[#222d42]"
            : "border-r border-slate-200 dark:border-[#222d42]",
          isCollapsed ? "w-16" : "w-60",
        )}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {isMobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            />

            {/* Drawer */}
            <motion.div
              initial={{ x: isRtl ? "100%" : "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: isRtl ? "100%" : "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 250 }}
              className={cn(
                "relative z-10 flex h-full w-72 flex-col bg-white dark:bg-[#0f1420] shadow-2xl",
                isRtl
                  ? "mr-auto border-l border-slate-200 dark:border-[#222d42]"
                  : "ml-auto border-r border-slate-200 dark:border-[#222d42]",
              )}
            >
              {renderNavContent(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </TooltipProvider>
  );
}
