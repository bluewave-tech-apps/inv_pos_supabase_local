/**
 * Stores Directory Route
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Plus, Warehouse, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LookupPageHeader } from "@/components/lookups/LookupPageHeader";
import { useStoreFilterStore } from "@/modules/organization/stores/store-filter.store";
import {
  useStores,
  useCreateStore,
  useUpdateStore,
  useUpdateStoreStatus,
} from "@/modules/organization/hooks/useStores";
import {
  useAssignableWarehouses,
  useAssignWarehouse,
  useStoreWarehouses,
} from "@/modules/organization/hooks/useStoreWarehouses";
import { StoreListTable } from "@/modules/organization/components/StoreListTable";
import { StoreFormDialog } from "@/modules/organization/components/StoreFormDialog";
import { StoreStatusDialog } from "@/modules/organization/components/StoreStatusDialog";
import { AssignWarehouseDialog } from "@/modules/organization/components/AssignWarehouseDialog";
import { listBranchesServerFn } from "@/modules/organization/api/organization.server";
import { listCurrenciesServerFn } from "@/modules/finance/api/currency.server";
import { useAuthorization } from "@/modules/rbac/hooks/useAuthorization";
import type {
  CreateStoreInput,
  StoreSummaryDTO,
} from "@/modules/organization/types/store.types";
import type { AssignWarehouseInput } from "@/modules/organization/types/store-warehouse.types";

export const Route = createFileRoute("/lookups/organization/stores/")({
  component: StoresPage,
});

function StoresPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { hasPermission } = useAuthorization();
  const canCreateStore = hasPermission("organization.store.create");
  const canAssignWarehouse = hasPermission("organization.store.assign_warehouse");
  const canReviewApprovals =
    hasPermission("organization.store.approve_assignment") ||
    hasPermission("organization.store.reject_assignment");

  const filter = useStoreFilterStore();
  const { data: storesData, isLoading } = useStores({
    search: filter.search,
    branchId: filter.branchId,
    storeType: filter.storeType || undefined,
    isActive: filter.isActive,
    page: filter.page,
    pageSize: filter.pageSize,
    sortBy: filter.sortBy,
    sortOrder: filter.sortOrder,
  });

  const [branches, setBranches] = useState<
    Array<{ id: string; branchCode: string; name: string }>
  >([]);
  const [currencies, setCurrencies] = useState<
    Array<{ id: number; code: string; name: string }>
  >([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<StoreSummaryDTO | null>(
    null,
  );
  const [assigningStore, setAssigningStore] = useState<StoreSummaryDTO | null>(
    null,
  );
  const [statusDialogStore, setStatusDialogStore] =
    useState<StoreSummaryDTO | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const createStoreMutation = useCreateStore();
  const updateStoreMutation = useUpdateStore();
  const updateStatusMutation = useUpdateStoreStatus();
  const assignWarehouseMutation = useAssignWarehouse();

  const { data: storeAssignments = [] } = useStoreWarehouses(
    assigningStore?.id ?? "",
  );
  const { data: availableWarehouses = [], isLoading: isWarehousesLoading } =
    useAssignableWarehouses(Boolean(assigningStore) && canAssignWarehouse);

  useEffect(() => {
    // Load active branches & currencies for filter and form selects
    listBranchesServerFn()
      .then((res) => {
        if (Array.isArray(res)) {
          setBranches(
            res.map((b: any) => ({
              id: b.id.toString(),
              branchCode: b.branchCode,
              name: b.name,
            })),
          );
        }
      })
      .catch(() => {});

    listCurrenciesServerFn()
      .then((res) => {
        if (Array.isArray(res)) {
          setCurrencies(
            res.map((c: any) => ({ id: c.id, code: c.code, name: c.name })),
          );
        }
      })
      .catch(() => {});
  }, []);

  const handleCreateNew = () => {
    setEditingStore(null);
    setErrorMessage(null);
    setIsDialogOpen(true);
  };

  const handleEdit = (store: StoreSummaryDTO) => {
    setEditingStore(store);
    setErrorMessage(null);
    setIsDialogOpen(true);
  };

  const handleViewDetails = (store: StoreSummaryDTO) => {
    navigate({
      to: "/lookups/organization/stores/$storeId",
      params: { storeId: store.id },
    });
  };

  const handleAssignWarehouse = (store: StoreSummaryDTO) => {
    setErrorMessage(null);
    setAssigningStore(store);
  };

  const handleAssignSubmit = async (input: AssignWarehouseInput) => {
    return assignWarehouseMutation.mutateAsync(input);
  };

  const handleToggleStatus = (store: StoreSummaryDTO) => {
    setErrorMessage(null);
    setStatusDialogStore(store);
  };

  const handleConfirmStatusChange = async (status: {
    isActive: boolean;
    reason: string;
  }) => {
    if (!statusDialogStore) return;
    try {
      await updateStatusMutation.mutateAsync({
        id: statusDialogStore.id,
        status,
      });
      setStatusDialogStore(null);
    } catch (err: any) {
      setErrorMessage(err.message || t("lookups.pages.stores.errStatusUpdate"));
      throw err;
    }
  };

  const handleFormSubmit = async (values: CreateStoreInput) => {
    setErrorMessage(null);
    try {
      if (editingStore) {
        await updateStoreMutation.mutateAsync({
          id: editingStore.id,
          data: values,
        });
      } else {
        await createStoreMutation.mutateAsync(values);
      }
    } catch (err: any) {
      setErrorMessage(err.message || t("lookups.pages.stores.errOperation"));
      throw err;
    }
  };

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <LookupPageHeader
        title={t("lookups.pages.stores.title")}
        description={t("lookups.pages.stores.description")}
        breadcrumbs={[
          { label: t("lookups.breadcrumbs.lookups"), href: "/lookups" },
          { label: t("lookups.breadcrumbs.organization"), href: "/lookups" },
          { label: t("lookups.breadcrumbs.stores") },
        ]}
      />

      {/* Global Alert Bar if error */}
      {errorMessage && (
        <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg flex items-center justify-between text-xs text-red-700 dark:text-red-300">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-red-500" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-zinc-400 hover:text-zinc-600"
          >
            {t("common.dismiss", "Dismiss")}
          </button>
        </div>
      )}

      {/* Main Action Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {canReviewApprovals && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                navigate({ to: "/lookups/organization/stores/approvals" })
              }
              className="text-xs text-zinc-700 dark:text-zinc-300"
            >
              <Warehouse className="h-3.5 w-3.5 me-1 text-purple-600" />
              {t("lookups.pages.stores.approvalsInboxBtn")}
            </Button>
          )}
        </div>

        {canCreateStore && (
          <Button
            onClick={handleCreateNew}
            size="sm"
            className="gap-1.5 shadow-sm"
          >
            <Plus className="h-4 w-4" />
            {t("lookups.pages.stores.createStoreBtn")}
          </Button>
        )}
      </div>

      {/* Store List Table */}
      <StoreListTable
        stores={storesData?.items || []}
        isLoading={isLoading}
        total={storesData?.total || 0}
        branches={branches}
        onViewDetails={handleViewDetails}
        onEditStore={handleEdit}
        onAssignWarehouse={handleAssignWarehouse}
        onToggleStatus={handleToggleStatus}
      />

      {/* Create / Edit Dialog */}
      <StoreFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        store={editingStore}
        branches={branches}
        currencies={currencies}
        onSubmit={handleFormSubmit}
      />

      {/* Quick Assign Warehouse Dialog */}
      {assigningStore && (
        <AssignWarehouseDialog
          open={Boolean(assigningStore)}
          onOpenChange={(open) => {
            if (!open) setAssigningStore(null);
          }}
          storeId={assigningStore.id}
          storeName={assigningStore.name}
          storeCode={assigningStore.storeCode}
          storeBranchId={assigningStore.branchId}
          storeBranchName={`${assigningStore.branchCode} - ${assigningStore.branchName}`}
          assignments={storeAssignments}
          availableWarehouses={availableWarehouses}
          isLoadingWarehouses={isWarehousesLoading}
          onAssign={handleAssignSubmit}
          onManageAll={() => {
            const targetId = assigningStore.id;
            setAssigningStore(null);
            navigate({
              to: "/lookups/organization/stores/$storeId",
              params: { storeId: targetId },
            });
          }}
        />
      )}

      {/* Activate / Deactivate Dialog */}
      {statusDialogStore && (
        <StoreStatusDialog
          isOpen={Boolean(statusDialogStore)}
          storeName={statusDialogStore.name}
          storeCode={statusDialogStore.storeCode}
          currentIsActive={statusDialogStore.isActive}
          onClose={() => setStatusDialogStore(null)}
          onConfirm={handleConfirmStatusChange}
          isLoading={updateStatusMutation.isPending}
        />
      )}
    </div>
  );
}
