import React, { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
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
  KeyRound,
  Settings,
  Sun,
  Moon,
  Laptop,
  Languages,
  Maximize2,
  User,
  LogOut,
  FolderTree,
  Globe,
  Building2,
  Warehouse,
  Scale,
  Coins,
  ShieldAlert,
  Receipt,
  Plus,
  TrendingUp,
  LayoutDashboard,
  History,
  BadgePercent,
  Layers,
  Sliders,
  Monitor,
  Calculator,
  Clock,
  Printer,
  CreditCard,
  LogIn,
  WifiOff,
  PauseCircle,
  RotateCcw,
  FileText,
  ShoppingBag,
  Package,
  ArrowRightLeft,
  Tag,
  GitMerge,
  Upload,
  PackageCheck,
  Box,
  Send,
  Navigation,
  AlertTriangle,
} from "lucide-react";
import { useAuthorization } from "@/modules/rbac/hooks/useAuthorization";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
} from "@/components/ui/command";
import { useTheme, type ThemeMode } from "@/lib/theme/useTheme";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { useAuth } from "@/modules/auth/hooks/useAuth";

interface CommandSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandSearchDialog({
  open,
  onOpenChange,
}: CommandSearchDialogProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const { changeLanguage, language } = useLanguage();
  const { logout, isAuthenticated } = useAuth();
  const { profile, hasPermission, hasAnyPermission, isLoading: isAuthLoading } =
    useAuthorization();
  const isSuperAdmin =
    profile?.effectivePermissions?.includes("*") ||
    profile?.effectivePermissions?.includes("system.super_admin") ||
    (profile?.roles || []).some((r) => r.roleKey === "super_admin");

  // Global keyboard shortcut: Ctrl+K / Cmd+K (authenticated users only)
  useEffect(() => {
    if (!isAuthenticated) {
      if (open) {
        onOpenChange(false);
      }
      return;
    }

    const down = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [isAuthenticated, open, onOpenChange]);

  const handleSelectRoute = (to: string) => {
    onOpenChange(false);
    navigate({ to });
  };

  const handleSetTheme = (mode: ThemeMode) => {
    setTheme(mode);
    onOpenChange(false);
  };

  const handleToggleLanguage = (targetLang: "en" | "ar") => {
    changeLanguage(targetLang);
    onOpenChange(false);
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
    onOpenChange(false);
  };

  const handleSignOut = async () => {
    onOpenChange(false);
    await logout();
    navigate({ to: "/auth/login" });
  };

  if (!isAuthenticated) {
    return null;
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("command.dialogTitle", "Command Search")}
      description={t(
        "command.dialogDescription",
        "Search navigation routes and quick workspace actions.",
      )}
    >
      <CommandInput placeholder={t("command.placeholder")} />
      <CommandList>
        <CommandEmpty>{t("command.noResults")}</CommandEmpty>

        {/* Navigation Group */}
        <CommandGroup heading={t("command.navigation")}>
          <CommandItem onSelect={() => handleSelectRoute("/")}>
            <Activity className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("nav.dashboard")}</span>
            <CommandShortcut>/</CommandShortcut>
          </CommandItem>

          <CommandItem onSelect={() => handleSelectRoute("/inventory")}>
            <Boxes className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
            <span>{t("nav.inventory")}</span>
          </CommandItem>

          <CommandItem
            onSelect={() => handleSelectRoute("/inventory/movements")}
          >
            <Truck className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
            <span>{t("nav.movements")}</span>
          </CommandItem>

          <CommandItem
            onSelect={() => handleSelectRoute("/suppliers")}
          >
            <Truck className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
            <span>{t("nav.suppliers")}</span>
          </CommandItem>

          {isSuperAdmin && (
            <>
              <CommandItem
                onSelect={() => handleSelectRoute("/settings/security")}
              >
                <ShieldCheck className="me-2 h-4 w-4 text-primary-text" />
                <span>{t("nav.sectionSecurity")}</span>
              </CommandItem>

              <CommandItem
                onSelect={() => handleSelectRoute("/settings/security/roles")}
              >
                <KeyRound className="me-2 h-4 w-4 text-primary-text" />
                <span>{t("nav.roles")}</span>
              </CommandItem>

              <CommandItem
                onSelect={() =>
                  handleSelectRoute("/settings/security/permissions")
                }
              >
                <KeyRound className="me-2 h-4 w-4 text-primary-text" />
                <span>{t("nav.permissions")}</span>
              </CommandItem>

              <CommandItem
                onSelect={() =>
                  handleSelectRoute("/settings/security/role-matrix")
                }
              >
                <Grid3X3 className="me-2 h-4 w-4 text-primary-text" />
                <span>{t("nav.roleMatrix")}</span>
              </CommandItem>

              <CommandItem
                onSelect={() =>
                  handleSelectRoute("/settings/security/assignments")
                }
              >
                <Users className="me-2 h-4 w-4 text-primary-text" />
                <span>{t("nav.assignments")}</span>
              </CommandItem>

              <CommandItem
                onSelect={() =>
                  handleSelectRoute("/settings/security/overrides")
                }
              >
                <ShieldAlert className="me-2 h-4 w-4 text-[var(--status-rose-text)]" />
                <span>{t("nav.overrides")}</span>
              </CommandItem>
            </>
          )}

          <CommandItem onSelect={() => handleSelectRoute("/admin")}>
            <Settings className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("nav.admin")}</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        {/* Price Lists & Pricing */}
        {(isSuperAdmin ||
          isAuthLoading ||
          hasPermission("products.price_list.view") ||
          hasPermission("products.price_list.assignment.view") ||
          hasPermission("products.pricing.preview") ||
          hasPermission("products.pricing.settings.view")) && (
          <>
            <CommandGroup heading={t("nav.sectionPriceLists")}>
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("products.price_list.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/products/price-lists")}
                >
                  <BadgePercent className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.priceLists")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("products.price_list.assignment.view")) && (
                <CommandItem
                  onSelect={() =>
                    handleSelectRoute("/products/price-lists/assignments")
                  }
                >
                  <Layers className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.priceListAssignments")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("products.pricing.preview")) && (
                <CommandItem
                  onSelect={() =>
                    handleSelectRoute("/products/price-lists/preview")
                  }
                >
                  <Sliders className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.priceListSimulator")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("products.pricing.settings.view")) && (
                <CommandItem
                  onSelect={() =>
                    handleSelectRoute("/products/price-lists/settings")
                  }
                >
                  <Settings className="me-2 h-4 w-4 text-muted-foreground" />
                  <span>{t("nav.priceListSettings")}</span>
                </CommandItem>
              )}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Purchasing & Procurement */}
        {(isSuperAdmin ||
          isAuthLoading ||
          hasPermission("purchasing.order.view") ||
          hasPermission("purchasing.dashboard.view")) && (
          <>
            <CommandGroup
              heading={t("nav.sectionPurchasing", "Purchasing & Procurement")}
            >
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("purchasing.dashboard.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/purchasing/dashboard")}
                >
                  <LayoutDashboard className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.purchasingDashboard")}</span>
                </CommandItem>
              )}

              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("purchasing.order.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/purchasing/orders")}
                >
                  <Receipt className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.purchaseOrders")}</span>
                </CommandItem>
              )}

              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("purchasing.order.create")) && (
                <CommandItem
                  onSelect={() =>
                    handleSelectRoute("/purchasing/orders/create")
                  }
                >
                  <Plus className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.createPurchaseOrder")}</span>
                </CommandItem>
              )}

              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("purchasing.receipt.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/purchasing/receipts")}
                >
                  <Truck className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.goodsReceipts")}</span>
                </CommandItem>
              )}

              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("purchasing.reports.view")) && (
                <>
                  <CommandItem
                    onSelect={() => handleSelectRoute("/purchasing/reports")}
                  >
                    <TrendingUp className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                    <span>{t("nav.purchasingReports")}</span>
                  </CommandItem>
                  <CommandItem
                    onSelect={() =>
                      handleSelectRoute(
                        "/purchasing/reports/price-variance",
                      )
                    }
                  >
                    <TrendingUp className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                    <span>Price Variance Analysis</span>
                  </CommandItem>
                </>
              )}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Sales & Invoicing */}
        {(isSuperAdmin ||
          isAuthLoading ||
          hasAnyPermission([
            "sales.reports.view",
            "sales.orders.view",
            "sales.order.view",
            "sales.fulfillment.view",
            "sales.invoices.view",
            "sales.invoices.view_all",
            "sales.invoice.view",
            "sales.credit.view",
          ])) && (
          <>
            <CommandGroup heading={t("nav.sectionSales")}>
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("sales.reports.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/sales")}>
                  <TrendingUp className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.salesDashboard")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasAnyPermission(["sales.orders.view", "sales.order.view"])) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/sales/orders")}
                >
                  <ShoppingBag className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.salesOrders")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasAnyPermission([
                  "sales.orders.create",
                  "sales.order.create",
                ])) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/sales/orders/create")}
                >
                  <Plus className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.createSalesOrder")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("sales.fulfillment.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/sales/fulfillment")}
                >
                  <Package className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.salesFulfillment")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasAnyPermission([
                  "sales.invoices.view",
                  "sales.invoices.view_all",
                  "sales.invoice.view",
                ])) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/sales/invoices")}
                >
                  <FileText className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.salesInvoices")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("sales.credit.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/sales/credit")}
                >
                  <ShieldAlert className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.salesCredit")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("sales.settings.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/sales/settings")}
                >
                  <Settings className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.salesSettings", "Sales & Pricing Settings")}</span>
                </CommandItem>
              )}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Fulfillment & Delivery */}
        {(isSuperAdmin ||
          isAuthLoading ||
          hasAnyPermission([
            "fulfillment_delivery.reports.view",
            "fulfillment_delivery.allocation.view",
            "fulfillment_delivery.picking.view",
            "fulfillment_delivery.packing.view",
            "fulfillment_delivery.shipments.view",
            "fulfillment_delivery.shipments.manage",
            "fulfillment_delivery.pickup.view",
            "fulfillment_delivery.tracking.view",
            "fulfillment_delivery.review.view",
            "fulfillment_delivery.exceptions.view",
          ])) && (
          <>
            <CommandGroup heading={t("nav.sectionFulfillment")}>
              {(isSuperAdmin ||
                isAuthLoading ||
                hasAnyPermission([
                  "fulfillment_delivery.reports.view",
                  "fulfillment_delivery.allocation.view",
                  "fulfillment_delivery.shipments.view",
                ])) && (
                <CommandItem onSelect={() => handleSelectRoute("/fulfillment")}>
                  <LayoutDashboard className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.fulfillmentDashboard")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("fulfillment_delivery.allocation.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/fulfillment/allocation")}
                >
                  <Layers className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.fulfillmentAllocation")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("fulfillment_delivery.picking.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/fulfillment/picking")}
                >
                  <PackageCheck className="me-2 h-4 w-4 text-[var(--status-purple-text)]" />
                  <span>{t("nav.fulfillmentPicking")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("fulfillment_delivery.packing.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/fulfillment/packing")}
                >
                  <Box className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.fulfillmentPacking")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("fulfillment_delivery.shipments.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/fulfillment/shipments")}
                >
                  <Truck className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.fulfillmentShipments")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("fulfillment_delivery.shipments.manage")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/fulfillment/dispatch")}
                >
                  <Send className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.fulfillmentDispatch")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("fulfillment_delivery.pickup.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/fulfillment/pickup")}
                >
                  <Store className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.fulfillmentPickup")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("fulfillment_delivery.tracking.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/fulfillment/tracking")}
                >
                  <Navigation className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.fulfillmentTracking")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("fulfillment_delivery.review.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/fulfillment/review")}
                >
                  <ShieldCheck className="me-2 h-4 w-4 text-[var(--status-purple-text)]" />
                  <span>{t("nav.fulfillmentReview")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("fulfillment_delivery.exceptions.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/fulfillment/exceptions")}
                >
                  <AlertTriangle className="me-2 h-4 w-4 text-[var(--status-rose-text)]" />
                  <span>{t("nav.fulfillmentExceptions")}</span>
                </CommandItem>
              )}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Customers */}
        {(isSuperAdmin ||
          isAuthLoading ||
          hasAnyPermission([
            "customers.view",
            "customers.create",
            "customers.groups.view",
            "customers.tags.view",
            "customers.credit.view",
            "customers.credit.approve",
            "customers.merge",
            "customers.import",
            "customers.reports.view",
            "customers.settings.view",
          ])) && (
          <>
            <CommandGroup heading={t("nav.sectionCustomers")}>
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("customers.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/customers")}>
                  <Users className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.customersDirectory")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("customers.create")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/customers/create")}
                >
                  <Plus className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.createCustomer")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("customers.groups.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/customers/groups")}
                >
                  <FolderTree className="me-2 h-4 w-4 text-[var(--status-purple-text)]" />
                  <span>{t("nav.customerGroups")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("customers.tags.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/customers/tags")}
                >
                  <Tag className="me-2 h-4 w-4 text-[var(--status-amber-text)]" />
                  <span>{t("nav.customerTags")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("customers.credit.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/customers/credit")}
                >
                  <ShieldAlert className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.customerCredit")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("customers.credit.approve")) && (
                <CommandItem
                  onSelect={() =>
                    handleSelectRoute("/customers/credit-approvals")
                  }
                >
                  <ShieldCheck className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.customerCreditApprovals")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("customers.merge")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/customers/merge")}
                >
                  <GitMerge className="me-2 h-4 w-4 text-[var(--status-amber-text)]" />
                  <span>{t("nav.customerMerge")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("customers.import")) && (
                <CommandItem
                  onSelect={() =>
                    handleSelectRoute("/customers/import-export")
                  }
                >
                  <Upload className="me-2 h-4 w-4 text-[var(--status-teal-text)]" />
                  <span>{t("nav.customerImportExport")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("customers.reports.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/customers/reports")}
                >
                  <TrendingUp className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.customerReports")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("customers.settings.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/customers/settings")}
                >
                  <Settings className="me-2 h-4 w-4 text-muted-foreground" />
                  <span>{t("nav.customerSettings")}</span>
                </CommandItem>
              )}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Transactions & Ledger */}
        {(isSuperAdmin ||
          isAuthLoading ||
          hasAnyPermission([
            "transactions.transaction.view",
            "transactions.reconciliation.view",
          ])) && (
          <>
            <CommandGroup heading={t("nav.sectionTransactions")}>
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("transactions.transaction.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/transactions")}
                >
                  <ArrowRightLeft className="me-2 h-4 w-4 text-[var(--status-purple-text)]" />
                  <span>{t("nav.transactionsHub")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("transactions.reconciliation.view")) && (
                <CommandItem
                  onSelect={() =>
                    handleSelectRoute("/transactions/reconciliation")
                  }
                >
                  <ShieldCheck className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.transactionsReconciliation")}</span>
                </CommandItem>
              )}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Suppliers & Vendors */}
        {(isSuperAdmin ||
          isAuthLoading ||
          hasPermission("suppliers.supplier.view") ||
          hasPermission("purchasing.supplier.manage")) && (
          <>
            <CommandGroup
              heading={t("nav.sectionSuppliers", "Suppliers & Vendors")}
            >
              <CommandItem onSelect={() => handleSelectRoute("/suppliers")}>
                <Truck className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                <span>{t("nav.suppliers", "Suppliers Directory")}</span>
              </CommandItem>
              <CommandItem onSelect={() => handleSelectRoute("/suppliers/new")}>
                <Plus className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                <span>{t("suppliers.newSupplier", "Register Supplier")}</span>
              </CommandItem>
              <CommandItem
                onSelect={() => handleSelectRoute("/suppliers/reports")}
              >
                <TrendingUp className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                <span>{t("nav.supplierReports", "Supplier Reports & Analytics")}</span>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Sales Channels */}
        {(isSuperAdmin ||
          isAuthLoading ||
          hasPermission("sales_channels.view") ||
          hasPermission("sales_channels.reports.view") ||
          hasPermission("sales_channels.audit_logs.view")) && (
          <>
            <CommandGroup
              heading={t("nav.sectionSalesChannels", "Sales Channels")}
            >
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("sales_channels.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/sales-channels")}
                >
                  <Store className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.salesChannels", "Sales Channels")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("sales_channels.create")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/sales-channels/new")}
                >
                  <Plus className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.createSalesChannel", "Create Sales Channel")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("sales_channels.reports.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/sales-channels/reports")}
                >
                  <TrendingUp className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.salesChannelReports", "Sales Channel Reports")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin ||
                isAuthLoading ||
                hasPermission("sales_channels.audit_logs.view")) && (
                <CommandItem
                  onSelect={() => handleSelectRoute("/sales-channels/audit-logs")}
                >
                  <History className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
                  <span>{t("nav.salesChannelAuditLogs", "Sales Channel Audit Logs")}</span>
                </CommandItem>
              )}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Point of Sale (POS) */}
        {(isSuperAdmin ||
          isAuthLoading ||
          hasPermission("pos.sale.create") ||
          hasPermission("pos.terminal.view") ||
          hasPermission("pos.session.view") ||
          hasPermission("pos.admin.view") ||
          hasPermission("pos.reports.view")) && (
          <>
            <CommandGroup heading={t("nav.sectionPos", "Point of Sale (POS)")}>
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.sale.create")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos")}>
                  <Monitor className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.posWorkspace")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.terminal.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/login")}>
                  <LogIn className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.posLogin")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.session.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/sessions")}>
                  <Clock className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.posSessions")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.cart.resume")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/suspended-carts")}>
                  <PauseCircle className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.posSuspendedCarts")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.return.create")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/returns")}>
                  <RotateCcw className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.posReturns")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.sale.history.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/history")}>
                  <History className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.posHistory")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.offline.queue.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/offline-queue")}>
                  <WifiOff className="me-2 h-4 w-4 text-primary-text" />
                  <span>{t("nav.posOfflineQueue")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.admin.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin")}>
                  <LayoutDashboard className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posAdminDashboard")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.terminal.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/terminals")}>
                  <Monitor className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posTerminals")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.register.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/registers")}>
                  <Calculator className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posRegisters")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.register_session.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/register-sessions")}>
                  <Clock className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posRegisterSessions")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.approval.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/approvals")}>
                  <ShieldCheck className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posApprovals")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.device.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/devices")}>
                  <Printer className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posDevices")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.payment_method.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/payment-methods")}>
                  <CreditCard className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posPaymentMethods")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.admin.roles.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/roles")}>
                  <KeyRound className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posRoles")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.settings.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/settings/general")}>
                  <Settings className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posSettings")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.reports.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/reports")}>
                  <TrendingUp className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posReports")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.reports.performance.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/employee-performance")}>
                  <Users className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posEmployeePerformance")}</span>
                </CommandItem>
              )}
              {(isSuperAdmin || isAuthLoading || hasPermission("pos.admin.audit.view")) && (
                <CommandItem onSelect={() => handleSelectRoute("/pos/admin/audit-logs")}>
                  <FileText className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
                  <span>{t("nav.posAuditLogs")}</span>
                </CommandItem>
              )}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* Lookups & Master Data Group */}
        <CommandGroup heading={t("nav.sectionLookups")}>
          <CommandItem onSelect={() => handleSelectRoute("/lookups")}>
            <FolderTree className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("nav.lookupsHub")}</span>
            <CommandShortcut>⌘L</CommandShortcut>
          </CommandItem>

          {/* Geography */}
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/geography/countries")}
          >
            <Globe className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
            <span>{t("nav.lookupsCountries")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/geography/regions")}
          >
            <Globe className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
            <span>{t("nav.lookupsRegions")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              handleSelectRoute("/lookups/geography/address-types")
            }
          >
            <Globe className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
            <span>{t("nav.lookupsAddressTypes")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/geography/addresses")}
          >
            <Globe className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
            <span>{t("nav.lookupsAddresses")}</span>
          </CommandItem>

          {/* Organization */}
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/organization/company")}
          >
            <Building2 className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
            <span>{t("nav.lookupsCompany")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              handleSelectRoute("/lookups/organization/branch-types")
            }
          >
            <Building2 className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
            <span>{t("nav.lookupsBranchTypes")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/organization/branches")}
          >
            <Building2 className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
            <span>{t("nav.lookupsBranches")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              handleSelectRoute("/lookups/organization/departments")
            }
          >
            <Building2 className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
            <span>{t("nav.lookupsDepartments")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              handleSelectRoute("/lookups/organization/business-activities")
            }
          >
            <Building2 className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
            <span>{t("nav.lookupsBusinessActivities")}</span>
          </CommandItem>

          {/* Warehouse */}
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/warehouse/warehouses")}
          >
            <Warehouse className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("nav.lookupsWarehouses")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/warehouse/types")}
          >
            <Warehouse className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("nav.lookupsWarehouseTypes")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/warehouse/statuses")}
          >
            <Warehouse className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("nav.lookupsWarehouseStatuses")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/warehouse/zones")}
          >
            <Warehouse className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("nav.lookupsZones")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/warehouse/locations")}
          >
            <Warehouse className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("nav.lookupsLocations")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              handleSelectRoute("/lookups/warehouse/storage-conditions")
            }
          >
            <Warehouse className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("nav.lookupsStorageConditions")}</span>
          </CommandItem>

          {/* Measurements */}
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/measurements/units")}
          >
            <Scale className="me-2 h-4 w-4 text-[var(--status-purple-text)]" />
            <span>{t("nav.lookupsUnits")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              handleSelectRoute("/lookups/measurements/categories")
            }
          >
            <Scale className="me-2 h-4 w-4 text-[var(--status-purple-text)]" />
            <span>{t("nav.lookupsUnitCategories")}</span>
          </CommandItem>

          {/* Financial */}
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/financial/currencies")}
          >
            <Coins className="me-2 h-4 w-4 text-[var(--status-amber-text)]" />
            <span>{t("nav.lookupsCurrencies")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              handleSelectRoute("/lookups/financial/exchange-rates")
            }
          >
            <Coins className="me-2 h-4 w-4 text-[var(--status-amber-text)]" />
            <span>{t("nav.lookupsExchangeRates")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              handleSelectRoute("/lookups/financial/tax-jurisdictions")
            }
          >
            <Coins className="me-2 h-4 w-4 text-[var(--status-amber-text)]" />
            <span>{t("nav.lookupsTaxJurisdictions")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/financial/taxes")}
          >
            <Coins className="me-2 h-4 w-4 text-[var(--status-amber-text)]" />
            <span>{t("nav.lookupsTaxes")}</span>
          </CommandItem>
          <CommandItem
            onSelect={() => handleSelectRoute("/lookups/financial/tax-rates")}
          >
            <Coins className="me-2 h-4 w-4 text-[var(--status-amber-text)]" />
            <span>{t("nav.lookupsTaxRates")}</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        {/* Quick Actions Group */}
        <CommandGroup heading={t("command.actions")}>
          <CommandItem onSelect={() => handleSetTheme("light")}>
            <Sun className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("command.switchThemeLight")}</span>
          </CommandItem>

          <CommandItem onSelect={() => handleSetTheme("dark")}>
            <Moon className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
            <span>{t("command.switchThemeDark")}</span>
          </CommandItem>

          <CommandItem onSelect={() => handleSetTheme("system")}>
            <Laptop className="me-2 h-4 w-4 text-muted-foreground" />
            <span>{t("command.switchThemeSystem")}</span>
          </CommandItem>

          {language !== "ar" ? (
            <CommandItem onSelect={() => handleToggleLanguage("ar")}>
              <Languages className="me-2 h-4 w-4 text-[var(--status-emerald-text)]" />
              <span>{t("command.switchLangAr")}</span>
            </CommandItem>
          ) : (
            <CommandItem onSelect={() => handleToggleLanguage("en")}>
              <Languages className="me-2 h-4 w-4 text-[var(--status-blue-text)]" />
              <span>{t("command.switchLangEn")}</span>
            </CommandItem>
          )}

          <CommandItem onSelect={handleToggleFullscreen}>
            <Maximize2 className="me-2 h-4 w-4 text-primary-text" />
            <span>{t("command.toggleFullscreen")}</span>
            <CommandShortcut>F11</CommandShortcut>
          </CommandItem>

          <CommandItem onSelect={() => handleSelectRoute("/admin")}>
            <User className="me-2 h-4 w-4 text-muted-foreground" />
            <span>{t("command.viewProfile")}</span>
          </CommandItem>

          <CommandItem onSelect={() => handleSelectRoute("/admin")}>
            <Settings className="me-2 h-4 w-4 text-muted-foreground" />
            <span>{t("command.systemSettings")}</span>
          </CommandItem>

          <CommandItem
            onSelect={handleSignOut}
            className="text-[var(--status-rose-text)] aria-selected:text-[var(--status-rose-text)]"
          >
            <LogOut className="me-2 h-4 w-4 text-[var(--status-rose-text)]" />
            <span>{t("command.signOut")}</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
