/**
 * Store Details & Warehouse Routing Route
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  XCircle,
  Layers,
  History,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { LookupPageHeader } from "@/components/lookups/LookupPageHeader";
import { useStore } from "@/modules/organization/hooks/useStores";
import {
  useStoreWarehouses,
  useAssignableWarehouses,
  useAssignWarehouse,
  useUpdateAssignmentCapabilities,
  useDeactivateAssignment,
  useSetDefaultSources,
} from "@/modules/organization/hooks/useStoreWarehouses";
import { WarehouseAssignmentMatrix } from "@/modules/organization/components/WarehouseAssignmentMatrix";
import { DefaultSourcesSelector } from "@/modules/organization/components/DefaultSourcesSelector";
import { StoreAuditHistoryTab } from "@/modules/organization/components/StoreAuditHistoryTab";
import { useAuthorization } from "@/modules/rbac/hooks/useAuthorization";
import type {
  AssignWarehouseInput,
  UpdateAssignmentCapabilitiesInput,
  SetDefaultSourcesInput,
} from "@/modules/organization/types/store-warehouse.types";

export const Route = createFileRoute("/lookups/organization/stores/$storeId")({
  component: StoreDetailPage,
});

function StoreDetailPage() {
  const { t } = useTranslation();
  const { storeId } = Route.useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuthorization();

  const canAssign = hasPermission("organization.store.assign_warehouse");
  const canUpdateAssignment =
    hasPermission("organization.store.update_assignment") ||
    hasPermission("organization.store.manage_priorities");
  const canDeactivateAssignment = hasPermission(
    "organization.store.deactivate_assignment",
  );
  const canManageSources = hasPermission("organization.store.manage_sources");
  const canViewWarehouses =
    hasPermission("organization.store.view_warehouses") ||
    hasPermission("organization.store.view_details") ||
    hasPermission("organization.store.view");

  const {
    data: store,
    isLoading: isStoreLoading,
    error: storeError,
  } = useStore(storeId);
  const { data: assignments = [], isLoading: isWhLoading } =
    useStoreWarehouses(storeId);
  const {
    data: availableWarehouses = [],
    isLoading: isAvailableWhLoading,
  } = useAssignableWarehouses(canAssign || canViewWarehouses);

  const [activeTab, setActiveTab] = useState<
    "warehouses" | "defaults" | "info" | "audit"
  >("warehouses");

  const assignMutation = useAssignWarehouse();
  const updateCapabilitiesMutation = useUpdateAssignmentCapabilities();
  const deactivateMutation = useDeactivateAssignment();
  const setDefaultSourcesMutation = useSetDefaultSources();

  const handleAssign = async (data: AssignWarehouseInput) => {
    return assignMutation.mutateAsync(data);
  };

  const handleUpdateCapabilities = async (
    id: string,
    data: UpdateAssignmentCapabilitiesInput,
  ) => {
    await updateCapabilitiesMutation.mutateAsync({ id, storeId, data });
  };

  const handleDeactivate = async (id: string): Promise<boolean> => {
    if (!window.confirm(t("lookups.pages.stores.confirmDeactivate"))) {
      return false;
    }
    await deactivateMutation.mutateAsync({ id, storeId });
    return true;
  };

  const handleSetDefaults = async (data: SetDefaultSourcesInput) => {
    await setDefaultSourcesMutation.mutateAsync(data);
  };

  if (isStoreLoading) {
    return (
      <div className="p-8 text-center text-sm text-zinc-500">
        {t("common.loading", "Loading...")}
      </div>
    );
  }

  if (storeError || !store) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-sm font-semibold text-red-600">
          {t("lookups.pages.stores.loadError")}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate({ to: "/lookups/organization/stores" })}
        >
          <ArrowLeft className="h-4 w-4 me-1 rtl:rotate-180" />
          {t("lookups.pages.stores.backToStores")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      {/* Back button and Header */}
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ to: "/lookups/organization/stores" })}
          className="text-xs text-zinc-500 mb-2 -ml-2"
        >
          <ArrowLeft className="h-3.5 w-3.5 me-1 rtl:rotate-180" />
          {t("lookups.pages.stores.backToStores")}
        </Button>

        <LookupPageHeader
          title={`${store.name} (${store.storeCode})`}
          description={t("lookups.pages.stores.subtitleSummary", {
            branchCode: store.branchCode,
            branchName: store.branchName,
            storeType: store.storeType,
            currencyCode: store.currencyCode,
          })}
          breadcrumbs={[
            { label: t("lookups.breadcrumbs.lookups"), href: "/lookups" },
            { label: t("lookups.breadcrumbs.organization"), href: "/lookups" },
            {
              label: t("lookups.breadcrumbs.stores"),
              href: "/lookups/organization/stores",
            },
            { label: store.storeCode },
          ]}
        />
      </div>

      {/* Store Quick Stats Card */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
          <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            {t("lookups.pages.stores.operationalStatus")}
          </span>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full ${
                store.isActive
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
              }`}
            >
              {store.isActive ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <XCircle className="h-3.5 w-3.5" />
              )}
              {store.isActive
                ? t("lookups.pages.stores.activeOutlet")
                : t("lookups.pages.stores.inactiveOutlet")}
            </span>
            {store.isDefault && (
              <span className="text-[10px] px-2 py-0.5 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-semibold rounded">
                {t("lookups.pages.stores.branchDefault")}
              </span>
            )}
          </div>
        </div>

        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
          <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            {t("lookups.pages.stores.linkedFacilities")}
          </span>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
              {assignments.length}
            </span>
            <span className="text-xs text-zinc-500">
              {t("lookups.pages.stores.warehousesCount")}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
          <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            {t("lookups.pages.stores.defaultSalesSource")}
          </span>
          <p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {store.defaultSalesWarehouseName || (
              <span className="text-amber-500 text-xs">
                {t("lookups.pages.stores.notConfigured")}
              </span>
            )}
          </p>
        </div>

        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
          <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            {t("lookups.pages.stores.contact")}
          </span>
          <p className="mt-1 text-xs text-zinc-700 dark:text-zinc-300 truncate">
            {store.phone ||
              store.email ||
              t("lookups.pages.stores.noContactDetails")}
          </p>
        </div>
      </div>

      {/* Tabs Header */}
      <div className="border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-6 text-sm">
        <button
          type="button"
          onClick={() => setActiveTab("warehouses")}
          className={`pb-2.5 font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === "warehouses"
              ? "border-b-2 border-purple-600 text-purple-600 dark:text-purple-400"
              : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
          }`}
        >
          <Layers className="h-4 w-4" />
          {t("lookups.pages.stores.tabRoutingMatrix")}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("defaults")}
          className={`pb-2.5 font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === "defaults"
              ? "border-b-2 border-purple-600 text-purple-600 dark:text-purple-400"
              : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
          }`}
        >
          <Building2 className="h-4 w-4" />
          {t("lookups.pages.stores.tabDefaults")}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("info")}
          className={`pb-2.5 font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === "info"
              ? "border-b-2 border-purple-600 text-purple-600 dark:text-purple-400"
              : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
          }`}
        >
          <Settings className="h-4 w-4" />
          {t("lookups.pages.stores.tabProfile")}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={`pb-2.5 font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === "audit"
              ? "border-b-2 border-purple-600 text-purple-600 dark:text-purple-400"
              : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
          }`}
        >
          <History className="h-4 w-4" />
          {t("lookups.pages.stores.tabAudit")}
        </button>
      </div>

      {/* Tab 1: Warehouse Matrix */}
      {activeTab === "warehouses" && (
        <WarehouseAssignmentMatrix
          storeId={store.id}
          storeName={store.name}
          storeCode={store.storeCode}
          storeBranchId={store.branchId}
          storeBranchName={`${store.branchCode} - ${store.branchName}`}
          assignments={assignments}
          availableWarehouses={availableWarehouses}
          isLoading={isWhLoading}
          isLoadingWarehouses={isAvailableWhLoading}
          canAssign={canAssign}
          canUpdate={canUpdateAssignment}
          canDeactivate={canDeactivateAssignment}
          onAssign={handleAssign}
          onUpdateCapabilities={handleUpdateCapabilities}
          onDeactivate={handleDeactivate}
        />
      )}

      {/* Tab 2: Default Operational Sources */}
      {activeTab === "defaults" && (
        <DefaultSourcesSelector
          storeId={store.id}
          assignments={assignments}
          onSaveDefaults={handleSetDefaults}
          isLoading={setDefaultSourcesMutation.isPending}
          canManageSources={canManageSources}
        />
      )}

      {/* Tab 3: Store Info & Policies */}
      {activeTab === "info" && (
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-6 space-y-6">
          <div>
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
              {t("lookups.pages.stores.masterDetails")}
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-zinc-500">
                  {t("lookups.pages.stores.storeCode")}
                </span>
                <p className="font-mono font-medium mt-0.5">
                  {store.storeCode}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">
                  {t("lookups.pages.stores.branch")}
                </span>
                <p className="font-medium mt-0.5">
                  {store.branchCode} - {store.branchName}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">
                  {t("lookups.pages.stores.classification")}
                </span>
                <p className="font-medium mt-0.5">{store.storeType}</p>
              </div>
              <div>
                <span className="text-zinc-500">
                  {t("lookups.pages.stores.currency")}
                </span>
                <p className="font-medium mt-0.5">{store.currencyCode}</p>
              </div>
              <div className="col-span-full">
                <span className="text-zinc-500">
                  {t("lookups.pages.stores.descriptionLabel")}
                </span>
                <p className="font-medium mt-0.5 text-zinc-700 dark:text-zinc-300">
                  {store.description || t("lookups.pages.stores.noDescription")}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
              {t("lookups.pages.stores.salesFlags")}
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-zinc-500">
                  {t("lookups.pages.stores.posCheckout")}
                </span>
                <p className="font-semibold text-emerald-600 mt-0.5">
                  {store.allowPosSales
                    ? t("lookups.pages.stores.enabled")
                    : t("lookups.pages.stores.disabled")}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">
                  {t("lookups.pages.stores.onlineOrders")}
                </span>
                <p className="font-semibold text-purple-600 mt-0.5">
                  {store.allowOnlineOrders
                    ? t("lookups.pages.stores.enabled")
                    : t("lookups.pages.stores.disabled")}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">
                  {t("lookups.pages.stores.customerReturns")}
                </span>
                <p className="font-semibold text-amber-600 mt-0.5">
                  {store.allowReturns
                    ? t("lookups.pages.stores.allowed")
                    : t("lookups.pages.stores.disabled")}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">
                  {t("lookups.pages.stores.negativeStock")}
                </span>
                <p
                  className={`font-semibold mt-0.5 ${
                    store.allowNegativeStock ? "text-red-500" : "text-zinc-600"
                  }`}
                >
                  {store.allowNegativeStock
                    ? t("lookups.pages.stores.permitted")
                    : t("lookups.pages.stores.strictZeroFloor")}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Audit History */}
      {activeTab === "audit" && <StoreAuditHistoryTab storeId={store.id} />}
    </div>
  );
}
