import React, { useState, useEffect } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Maximize,
  Minimize,
  Sun,
  Moon,
  Laptop,
  Languages,
  Check,
  User,
  Settings,
  LogOut,
  ChevronDown,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTheme, type ThemeMode } from "@/lib/theme/useTheme";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { useUIStore } from "@/stores/ui.store";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useAuthorization } from "@/modules/rbac/hooks/useAuthorization";
import { NotificationBell } from "@/modules/notifications/components/NotificationBell";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";
import { LogoutPendingSyncDialog } from "@/components/pwa/LogoutPendingSyncDialog";
import { getPendingOfflineCounts } from "@/lib/pwa/sync-orchestrator";
import { purgeAllClientSessionState } from "@/lib/pwa/session-purge";
import { clearRouteSessionCache } from "@/modules/auth/utils/route-session-cache";

interface AppNavbarProps {
  isSidebarCollapsed?: boolean;
  isMobileSidebarOpen?: boolean;
  onToggleSidebarCollapse?: () => void;
  onToggleMobileSidebar?: () => void;
  onOpenCommandSearch?: () => void;
}

export function AppNavbar({
  isSidebarCollapsed: propIsSidebarCollapsed,
  isMobileSidebarOpen: propIsMobileSidebarOpen,
  onToggleSidebarCollapse: propOnToggleSidebarCollapse,
  onToggleMobileSidebar: propOnToggleMobileSidebar,
  onOpenCommandSearch: propOnOpenCommandSearch,
}: AppNavbarProps = {}) {
  const uiStore = useUIStore();
  const isSidebarCollapsed =
    propIsSidebarCollapsed ?? uiStore.isSidebarCollapsed;
  const isMobileSidebarOpen =
    propIsMobileSidebarOpen ?? uiStore.isMobileSidebarOpen;
  const onToggleSidebarCollapse =
    propOnToggleSidebarCollapse ?? uiStore.toggleSidebarCollapse;
  const onToggleMobileSidebar =
    propOnToggleMobileSidebar ?? uiStore.toggleMobileSidebar;
  const onOpenCommandSearch =
    propOnOpenCommandSearch ?? (() => uiStore.setCommandSearchOpen(true));

  const { t } = useTranslation();
  const navigate = useNavigate();
  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;
  const {
    theme,
    setTheme,
    layoutDensity,
    setLayoutDensity,
    contentWidth,
    setContentWidth,
  } = uiStore;
  const { language, changeLanguage, isRtl } = useLanguage();
  const queryClient = useQueryClient();
  const { user, employeeProfile, logout, isAuthenticated } = useAuth();
  const { roles: activeRoles } = useAuthorization();

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [logoutWarningOpen, setLogoutWarningOpen] = useState(false);
  const [pendingLogoutCount, setPendingLogoutCount] = useState(0);

  const performLogout = async () => {
    await logout();
    clearRouteSessionCache(queryClient);
    await purgeAllClientSessionState(queryClient);
    if (typeof window !== "undefined") {
      window.location.replace("/auth/login");
      return;
    }
    navigate({ to: "/auth/login" });
  };

  const handleSignOutClick = async () => {
    const scopeId =
      employeeProfile?.companyId ?? employeeProfile?.primaryBranchId ?? null;
    const counts = getPendingOfflineCounts(scopeId);
    if (counts.totalPending > 0) {
      setPendingLogoutCount(counts.totalPending);
      setLogoutWarningOpen(true);
      return;
    }
    await performLogout();
  };

  // Track fullscreen state
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // Determine current page section titles
  const getSectionTitle = () => {
    if (currentPath === "/") return t("nav.dashboard");
    if (currentPath.startsWith("/inventory/movements"))
      return t("nav.movements");
    if (currentPath.startsWith("/inventory")) return t("nav.inventory");

    if (currentPath.startsWith("/suppliers/new"))
      return `${t("nav.sectionSuppliers", "Suppliers")} • ${t("suppliers.newSupplier", "Register Supplier")}`;
    if (currentPath.startsWith("/suppliers/reports"))
      return `${t("nav.sectionSuppliers", "Suppliers")} • ${t("nav.supplierReports", "Reports & Analytics")}`;
    if (currentPath.startsWith("/suppliers/") && currentPath !== "/suppliers/")
      return `${t("nav.sectionSuppliers", "Suppliers")} • ${t("suppliers.editSupplier", "Supplier Profile")}`;
    if (currentPath.startsWith("/suppliers"))
      return t("nav.sectionSuppliers", "Suppliers & Vendors");

    if (currentPath.startsWith("/purchasing/orders/create"))
      return `${t("nav.sectionPurchasing", "Purchasing")} • ${t("nav.createPurchaseOrder", "Create PO")}`;
    if (currentPath.startsWith("/purchasing/orders"))
      return `${t("nav.sectionPurchasing", "Purchasing")} • ${t("nav.purchaseOrders", "Purchase Orders")}`;
    if (currentPath.startsWith("/purchasing/receipts"))
      return `${t("nav.sectionPurchasing", "Purchasing")} • ${t("nav.goodsReceipts", "Goods Receipts")}`;
    if (currentPath.startsWith("/purchasing/reports"))
      return `${t("nav.sectionPurchasing", "Purchasing")} • ${t("nav.purchasingReports", "Reports")}`;
    if (currentPath.startsWith("/purchasing/dashboard"))
      return `${t("nav.sectionPurchasing", "Purchasing")} • ${t("nav.purchasingDashboard", "Dashboard")}`;
    if (currentPath.startsWith("/purchasing"))
      return t("nav.sectionPurchasing", "Purchasing & Procurement");
    if (currentPath.startsWith("/refunds/reports"))
      return `${t("nav.sectionRefunds", "Refund Management")} • ${t("nav.refundsReports", "Reports")}`;
    if (currentPath.startsWith("/refunds/config"))
      return `${t("nav.sectionRefunds", "Refund Management")} • ${t("nav.refundsConfig", "Settings")}`;
    if (currentPath.startsWith("/refunds/new"))
      return `${t("nav.sectionRefunds", "Refund Management")} • ${t("nav.refundsCreate", "New Refund")}`;
    if (currentPath.startsWith("/refunds/list"))
      return `${t("nav.sectionRefunds", "Refund Management")} • ${t("nav.refundsRequests", "Requests")}`;
    if (currentPath.startsWith("/refunds"))
      return t("nav.sectionRefunds", "Refund Management");
    if (currentPath.startsWith("/pos/admin/terminals"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posTerminals", "POS Terminals")}`;
    if (currentPath.startsWith("/pos/admin/registers"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posRegisters", "Cash Registers")}`;
    if (currentPath.startsWith("/pos/admin/register-sessions"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posRegisterSessions", "Register Sessions")}`;
    if (currentPath.startsWith("/pos/admin/approvals"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posApprovals", "POS Approvals")}`;
    if (currentPath.startsWith("/pos/admin/devices"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posDevices", "POS Devices & Printers")}`;
    if (currentPath.startsWith("/pos/admin/payment-methods"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posPaymentMethods", "POS Payment Methods")}`;
    if (currentPath.startsWith("/pos/admin/roles"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posRoles", "POS Roles & Permissions")}`;
    if (currentPath.startsWith("/pos/admin/settings"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posSettings", "POS Settings")}`;
    if (currentPath.startsWith("/pos/admin/reports"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posReports", "POS Reports")}`;
    if (currentPath.startsWith("/pos/admin/employee-performance"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posEmployeePerformance", "Cashier Performance")}`;
    if (currentPath.startsWith("/pos/admin/audit-logs"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posAuditLogs", "POS Audit Logs")}`;
    if (currentPath.startsWith("/pos/admin"))
      return `${t("nav.sectionPosAdmin", "POS Administration")} • ${t("nav.posAdminDashboard", "POS Control Center")}`;
    if (currentPath.startsWith("/pos/login"))
      return `${t("nav.sectionPosOps", "POS Operations")} • ${t("nav.posLogin", "POS Operator Login")}`;
    if (currentPath.startsWith("/pos/sessions"))
      return `${t("nav.sectionPosOps", "POS Operations")} • ${t("nav.posSessions", "POS Sessions")}`;
    if (currentPath.startsWith("/pos/suspended-carts"))
      return `${t("nav.sectionPosOps", "POS Operations")} • ${t("nav.posSuspendedCarts", "Suspended Carts")}`;
    if (currentPath.startsWith("/pos/returns"))
      return `${t("nav.sectionPosOps", "POS Operations")} • ${t("nav.posReturns", "POS Returns & Exchanges")}`;
    if (currentPath.startsWith("/pos/history"))
      return `${t("nav.sectionPosOps", "POS Operations")} • ${t("nav.posHistory", "Order History")}`;
    if (currentPath.startsWith("/pos/offline-queue"))
      return `${t("nav.sectionPosOps", "POS Operations")} • ${t("nav.posOfflineQueue", "Offline Sync Queue")}`;
    if (currentPath.startsWith("/pos"))
      return `${t("nav.sectionPos", "Point of Sale (POS)")} • ${t("nav.posWorkspace", "POS Checkout")}`;
    if (currentPath.startsWith("/events")) return t("nav.events");
    if (currentPath.startsWith("/settings/security/role-matrix"))
      return `${t("nav.sectionSecurity")} • ${t("nav.roleMatrix")}`;
    if (currentPath.startsWith("/settings/security/roles"))
      return `${t("nav.sectionSecurity")} • ${t("nav.roles")}`;
    if (currentPath.startsWith("/settings/security/permissions"))
      return `${t("nav.sectionSecurity")} • ${t("nav.permissions")}`;
    if (currentPath.startsWith("/settings/security/assignments"))
      return `${t("nav.sectionSecurity")} • ${t("nav.assignments")}`;
    if (currentPath.startsWith("/settings/security/overrides"))
      return `${t("nav.sectionSecurity")} • ${t("nav.overrides")}`;
    if (currentPath.startsWith("/settings/security/approval-policies"))
      return `${t("nav.sectionSecurity")} • ${t("nav.approvalPolicies")}`;
    if (currentPath.startsWith("/settings/security/audit-logs"))
      return `${t("nav.sectionSecurity")} • ${t("nav.auditLogs")}`;
    if (currentPath.startsWith("/settings/security/modules"))
      return `${t("nav.sectionSecurity")} • ${t("nav.modules")}`;
    if (currentPath.startsWith("/settings/security/screens"))
      return `${t("nav.sectionSecurity")} • ${t("nav.screens")}`;
    if (currentPath.startsWith("/settings/security"))
      return t("nav.sectionSecurity");

    if (currentPath.startsWith("/fulfillment/allocation"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentAllocation")}`;
    if (currentPath.startsWith("/fulfillment/awaiting-fulfillment"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentAllocation")}`;
    if (currentPath.startsWith("/fulfillment/picking"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentPicking")}`;
    if (currentPath.startsWith("/fulfillment/packing"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentPacking")}`;
    if (currentPath.startsWith("/fulfillment/shipments"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentShipments")}`;
    if (currentPath.startsWith("/fulfillment/dispatch"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentDispatch")}`;
    if (currentPath.startsWith("/fulfillment/pickup"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentPickup")}`;
    if (currentPath.startsWith("/fulfillment/tracking"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentTracking")}`;
    if (currentPath.startsWith("/fulfillment/review"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentReview")}`;
    if (currentPath.startsWith("/fulfillment/exceptions"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentExceptions")}`;
    if (currentPath.startsWith("/fulfillment/orders"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentOrders")}`;
    if (currentPath.startsWith("/fulfillment/quality"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentQuality")}`;
    if (currentPath.startsWith("/fulfillment/fleetbase"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentFleetbase")}`;
    if (currentPath.startsWith("/fulfillment/reports"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentReports")}`;
    if (currentPath.startsWith("/fulfillment/settings"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentSettings")}`;
    if (currentPath.startsWith("/fulfillment"))
      return `${t("nav.sectionFulfillment")} • ${t("nav.fulfillmentDashboard")}`;

    if (currentPath.startsWith("/admin")) return t("nav.admin");
    if (currentPath.startsWith("/lookups/geography"))
      return `${t("nav.lookupsHub")} • ${t("nav.lookupsGeography")}`;
    if (currentPath.startsWith("/lookups/organization"))
      return `${t("nav.lookupsHub")} • ${t("nav.lookupsOrganization")}`;
    if (currentPath.startsWith("/lookups/warehouse"))
      return `${t("nav.lookupsHub")} • ${t("nav.lookupsWarehouse")}`;
    if (currentPath.startsWith("/lookups/measurements"))
      return `${t("nav.lookupsHub")} • ${t("nav.lookupsMeasurements")}`;
    if (currentPath.startsWith("/lookups/financial"))
      return `${t("nav.lookupsHub")} • ${t("nav.lookupsFinancial")}`;
    if (currentPath.startsWith("/lookups")) return t("nav.lookupsHub");
    return t("app.name");
  };

  return (
    <TooltipProvider delayDuration={200}>
      <header className="sticky top-0 z-40 flex h-14 w-full items-center justify-between border-b border-border apple-glass px-4 transition-colors duration-200 sm:px-6">
        {/* Left Side: Sidebar triggers & Breadcrumb */}
        <div className="flex items-center gap-3">
          {isAuthenticated && (
            <>
              {/* Mobile hamburger trigger */}
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleMobileSidebar}
                className="md:hidden text-foreground hover:bg-secondary/80"
                aria-label={t("navbar.toggleMobileMenu", "Toggle navigation menu")}
                aria-expanded={isMobileSidebarOpen}
                aria-controls="mobile-navigation-drawer"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </Button>

              {/* Desktop sidebar collapse/expand trigger */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={onToggleSidebarCollapse}
                    className="hidden md:flex text-muted-foreground hover:text-primary-text hover:bg-accent"
                    aria-label={
                      isSidebarCollapsed
                        ? t("navbar.expandSidebar", "Expand navigation sidebar")
                        : t("navbar.collapseSidebar", "Collapse navigation sidebar")
                    }
                    aria-expanded={!isSidebarCollapsed}
                  >
                    {isSidebarCollapsed ? (
                      <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                    ) : (
                      <PanelLeftClose className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side={isRtl ? "left" : "right"}>
                  {isSidebarCollapsed
                    ? t("navbar.expandSidebar", "Expand navigation sidebar")
                    : t("navbar.collapseSidebar", "Collapse navigation sidebar")}
                </TooltipContent>
              </Tooltip>
            </>
          )}

          {/* Page section indicator */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden sm:inline-block font-mono text-[11px] text-muted-foreground uppercase tracking-wider shrink-0">
              {t("app.name")}
            </span>
            <span className="hidden sm:inline-block text-border-strong shrink-0" aria-hidden="true">
              /
            </span>
            <p
              aria-current="location"
              className="apple-display text-xs sm:text-sm font-semibold text-foreground truncate"
            >
              {getSectionTitle()}
            </p>
          </div>
        </div>

        {/* Center / Search Trigger Button (Apple Pill Search Bar - authenticated only) */}
        {isAuthenticated ? (
          <div className="flex-1 max-w-xs sm:max-w-md mx-2 sm:mx-6">
            <button
              type="button"
              onClick={onOpenCommandSearch}
              aria-label={t("navbar.searchPlaceholder")}
              aria-keyshortcuts="Meta+K Control+K"
              className="group flex min-h-9 w-full items-center justify-between rounded-full border border-border bg-card/85 dark:bg-surface-elevated/80 px-3.5 py-1.5 text-xs text-muted-foreground transition-all hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.99] motion-reduce:active:scale-100 cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary-text transition-colors" aria-hidden="true" />
                <span className="truncate">{t("navbar.searchPlaceholder")}</span>
              </div>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded-full border border-border bg-secondary px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground group-hover:text-primary-text">
                <span className="text-[9px]">⌘</span>K
              </kbd>
            </button>
          </div>
        ) : (
          <div className="flex-1" />
        )}

        {/* Right Side Actions: Notifications, Fullscreen, Language, Theme, Avatar */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {isAuthenticated && <NotificationBell enabled={isAuthenticated} />}
          {/* Fullscreen Button */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleFullscreen}
                className="hidden sm:flex text-muted-foreground hover:text-primary-text hover:bg-accent"
                aria-label={
                  isFullscreen
                    ? t("navbar.exitFullscreen")
                    : t("navbar.fullscreen")
                }
              >
                {isFullscreen ? (
                  <Minimize className="h-4 w-4" />
                ) : (
                  <Maximize className="h-4 w-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {isFullscreen
                ? t("navbar.exitFullscreen")
                : t("navbar.fullscreen")}
            </TooltipContent>
          </Tooltip>

          {/* Language Switcher Dropdown */}
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex items-center gap-1.5 px-2.5 text-foreground hover:text-primary-text hover:bg-accent font-medium text-xs"
                    aria-label={t("navbar.language")}
                  >
                    <Languages className="h-4 w-4 text-primary-text" />
                    <span className="hidden sm:inline uppercase text-[11px] font-mono">
                      {language}
                    </span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{t("navbar.language")}</TooltipContent>
            </Tooltip>

            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuLabel>{t("navbar.language")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => changeLanguage("en")}
                className="flex items-center justify-between"
              >
                <span>{t("navbar.english")}</span>
                {language === "en" && (
                  <Check className="h-3.5 w-3.5 text-primary-text" />
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => changeLanguage("ar")}
                className="flex items-center justify-between"
              >
                <span>{t("navbar.arabic")}</span>
                {language === "ar" && (
                  <Check className="h-3.5 w-3.5 text-primary-text" />
                )}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Theme Toggler Dropdown */}
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-foreground hover:text-primary-text hover:bg-accent"
                    aria-label={t("navbar.theme")}
                  >
                    {theme === "light" ? (
                      <Sun className="h-4 w-4 text-primary-text" />
                    ) : theme === "dark" ? (
                      <Moon className="h-4 w-4 text-primary-text" />
                    ) : (
                      <Laptop className="h-4 w-4 text-muted-foreground" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{t("navbar.theme")}</TooltipContent>
            </Tooltip>

            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuLabel>{t("navbar.theme")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setTheme("light")}
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Sun className="h-3.5 w-3.5 text-[var(--status-amber-text)]" />
                  <span>{t("navbar.light")}</span>
                </div>
                {theme === "light" && (
                  <Check className="h-3.5 w-3.5 text-primary-text" />
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setTheme("dark")}
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Moon className="h-3.5 w-3.5 text-primary-text" />
                  <span>{t("navbar.dark")}</span>
                </div>
                {theme === "dark" && (
                  <Check className="h-3.5 w-3.5 text-primary-text" />
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setTheme("system")}
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Laptop className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>{t("navbar.system")}</span>
                </div>
                {theme === "system" && (
                  <Check className="h-3.5 w-3.5 text-primary-text" />
                )}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Quick Layout Options Dropdown */}
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-foreground hover:text-primary-text hover:bg-accent"
                    aria-label={t("navbar.layoutOptions", "Layout options")}
                  >
                    <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>
                {t("navbar.layoutOptions", "Layout options")}
              </TooltipContent>
            </Tooltip>

            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>
                {t("navbar.layoutDensity", "Layout Density")}
              </DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() => setLayoutDensity("comfortable")}
                className="flex items-center justify-between text-xs"
              >
                <span>{t("navbar.comfortable", "Comfortable")}</span>
                {layoutDensity === "comfortable" && (
                  <Check className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setLayoutDensity("compact")}
                className="flex items-center justify-between text-xs"
              >
                <span>{t("navbar.compact", "Compact")}</span>
                {layoutDensity === "compact" && (
                  <Check className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
                )}
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuLabel>
                {t("navbar.contentWidth", "Content Width")}
              </DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() => setContentWidth("contained")}
                className="flex items-center justify-between text-xs"
              >
                <span>{t("navbar.containedWidth", "Contained (Max 7XL)")}</span>
                {contentWidth === "contained" && (
                  <Check className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setContentWidth("full")}
                className="flex items-center justify-between text-xs"
              >
                <span>{t("navbar.fullWidth", "Full Width")}</span>
                {contentWidth === "full" && (
                  <Check className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
                )}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* PWA Install Button (hidden when already installed) */}
          <PwaInstallButton />

          {/* User Avatar Dropdown or Sign In */}
          {isAuthenticated ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex h-9 w-9 items-center justify-center rounded-full p-0.5 outline-none ring-offset-background transition-all hover:ring-2 hover:ring-ring/50 focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                  aria-label={t("navbar.userAccountMenu", "User account menu")}
                >
                  <div className="relative">
                    <Avatar className="h-8 w-8 cursor-pointer border border-primary/35">
                      <AvatarFallback className="bg-accent text-accent-foreground text-xs font-semibold font-mono">
                        {employeeProfile
                          ? `${employeeProfile.firstName[0] || ""}${employeeProfile.lastName[0] || ""}`.toUpperCase()
                          : user?.email?.slice(0, 2).toUpperCase() || "OP"}
                      </AvatarFallback>
                    </Avatar>
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 end-0 h-2 w-2 rounded-full bg-[var(--status-emerald-dot)] ring-2 ring-card"
                    />
                  </div>
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="end" className="w-56">
                {/* Profile Details Header */}
                <div className="flex flex-col space-y-1 p-2">
                  <p className="text-xs font-semibold leading-none text-popover-foreground">
                    {employeeProfile?.fullName ||
                      user?.email?.split("@")[0] ||
                      t("user.name")}
                  </p>
                  <p className="font-mono text-[10px] leading-none text-muted-foreground">
                    {employeeProfile?.email || user?.email || t("user.email")}
                  </p>
                  <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                    {employeeProfile?.primaryBranchName && (
                      <span className="inline-block rounded-full bg-[var(--status-blue-bg)] border border-[var(--status-blue-border)] px-2 py-0.5 font-mono text-[9px] font-semibold text-[var(--status-blue-text)]">
                        {employeeProfile.primaryBranchName}
                      </span>
                    )}
                    <span className="inline-block rounded-full bg-accent border border-primary/25 px-2 py-0.5 font-mono text-[9px] font-semibold text-accent-foreground tracking-wider">
                      {employeeProfile?.jobTitle ||
                        (isAuthenticated ? "AUTHENTICATED" : t("user.role"))}
                    </span>
                  </div>
                </div>

                <DropdownMenuSeparator />

                <DropdownMenuItem onClick={() => navigate({ to: "/admin" })}>
                  <User className="me-2 h-3.5 w-3.5 text-muted-foreground" />
                  <span>{t("user.profile")}</span>
                </DropdownMenuItem>

                <DropdownMenuItem onClick={() => navigate({ to: "/admin" })}>
                  <Settings className="me-2 h-3.5 w-3.5 text-muted-foreground" />
                  <span>{t("user.settings")}</span>
                </DropdownMenuItem>

                <DropdownMenuItem onClick={toggleFullscreen}>
                  {isFullscreen ? (
                    <Minimize className="me-2 h-3.5 w-3.5 text-muted-foreground" />
                  ) : (
                    <Maximize className="me-2 h-3.5 w-3.5 text-muted-foreground" />
                  )}
                  <span>
                    {isFullscreen
                      ? t("navbar.exitFullscreen")
                      : t("navbar.fullscreen")}
                  </span>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                <DropdownMenuItem
                  destructive
                  onClick={handleSignOutClick}
                  className="cursor-pointer"
                >
                  <LogOut className="me-2 h-3.5 w-3.5" />
                  <span>{t("navbar.signOut")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              variant="default"
              size="sm"
              onClick={() => navigate({ to: "/auth/login" })}
              className="h-8 gap-1.5 text-xs"
            >
              <User className="h-3.5 w-3.5" />
              <span>{t("auth:login.submitButton", "Sign In")}</span>
            </Button>
          )}
        </div>
      </header>

      <LogoutPendingSyncDialog
        open={logoutWarningOpen}
        onOpenChange={setLogoutWarningOpen}
        pendingCount={pendingLogoutCount}
        onConfirmLogout={performLogout}
      />
    </TooltipProvider>
  );
}
