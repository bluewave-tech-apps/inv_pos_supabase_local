import React, { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Eye, Edit2, Trash2, Loader2 } from "lucide-react";
import { LookupPageHeader } from "@/components/lookups/LookupPageHeader";
import {
  LookupDataTable,
  type ColumnDef,
} from "@/components/lookups/LookupDataTable";
import { Button } from "@/components/ui/button";
import { listBranchesServerFn } from "@/modules/organization/api/organization.server";
import { useAuthorization } from "@/modules/rbac/hooks/useAuthorization";
import { AccessDeniedNotice } from "@/modules/rbac/components/PermissionGate";
import {
  useWarehouses,
  useWarehouseTypes,
  useWarehouseStatuses,
} from "@/modules/warehouse/queries/useWarehouses";
import type { WarehouseListItemDTO } from "@/modules/warehouse/types/warehouse.types";
import { WarehouseDetailsDialog } from "@/modules/warehouse/components/WarehouseDetailsDialog";
import { WarehouseFormDialog } from "@/modules/warehouse/components/WarehouseFormDialog";
import { WarehouseDeleteDialog } from "@/modules/warehouse/components/WarehouseDeleteDialog";

export const Route = createFileRoute("/lookups/warehouse/warehouses")({
  component: WarehousesPage,
});

function WarehousesPage() {
  const { t } = useTranslation();
  const { hasPermission, isLoading: authLoading } = useAuthorization();

  const canView = hasPermission("warehouses.warehouse.view");
  const canCreate = hasPermission("warehouses.warehouse.create");
  const canUpdate = hasPermission("warehouses.warehouse.update");
  const canDelete = hasPermission("warehouses.warehouse.delete");

  const [viewingWarehouseId, setViewingWarehouseId] = useState<string | null>(
    null,
  );
  const [isViewOpen, setIsViewOpen] = useState(false);

  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [editingWarehouse, setEditingWarehouse] =
    useState<WarehouseListItemDTO | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const [deletingWarehouse, setDeletingWarehouse] =
    useState<WarehouseListItemDTO | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const { data = [], isLoading } = useWarehouses(canView);
  const { data: types = [] } = useWarehouseTypes(canView);
  const { data: statuses = [] } = useWarehouseStatuses(canView);
  const { data: branches = [] } = useQuery({
    queryKey: ["warehouses", "branches"],
    queryFn: () => listBranchesServerFn({}),
    enabled: canView,
  });

  if (authLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-amber-500 mb-2" />
        <p className="text-xs font-medium">
          {t("common.loading", "Checking access authorization...")}
        </p>
      </div>
    );
  }

  if (!canView) {
    return <AccessDeniedNotice screenKey="warehouses.facilities" />;
  }

  const handleOpenCreate = () => {
    if (!canCreate) return;
    setFormMode("create");
    setEditingWarehouse(null);
    setIsFormOpen(true);
  };

  const handleOpenView = (item: WarehouseListItemDTO) => {
    setViewingWarehouseId(item.id);
    setIsViewOpen(true);
  };

  const handleOpenEdit = (item: WarehouseListItemDTO) => {
    if (!canUpdate) return;
    setFormMode("edit");
    setEditingWarehouse(item);
    setIsFormOpen(true);
  };

  const handleOpenDelete = (item: WarehouseListItemDTO) => {
    if (!canDelete) return;
    setDeletingWarehouse(item);
    setIsDeleteOpen(true);
  };

  const columns: ColumnDef<WarehouseListItemDTO>[] = [
    {
      header: t("lookups.pages.warehouses.colCode", "Code"),
      accessorKey: "warehouseCode",
      sortable: true,
      className: "font-mono font-semibold",
    },
    {
      header: t("lookups.pages.warehouses.colName", "Warehouse Name"),
      accessorKey: "name",
      sortable: true,
    },
    {
      header: t("lookups.pages.warehouses.colBranch", "Operating Branch"),
      accessorKey: "branchName",
      sortable: true,
    },
    {
      header: t("lookups.pages.warehouses.colType", "Type"),
      accessorKey: "warehouseTypeName",
      sortable: true,
      cell: (item) => (
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {item.warehouseTypeName}
        </span>
      ),
    },
    {
      header: t("lookups.pages.warehouses.colCentral", "Central Facility"),
      accessorKey: "isCentral",
      sortable: true,
      cell: (item) =>
        item.isCentral ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
            {t("lookups.pages.warehouses.centralBadge", "CENTRAL HUB")}
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">
            {t("lookups.pages.warehouses.branchFacility", "Branch")}
          </span>
        ),
    },
    {
      header: t("lookups.pages.warehouses.colStatus", "Status"),
      accessorKey: "warehouseStatusName",
      sortable: true,
      cell: (item) => (
        <span
          className={
            item.isOperational
              ? "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
              : "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
          }
        >
          {item.warehouseStatusName}
        </span>
      ),
    },
    {
      header: t("lookups.pages.warehouses.colNegativeStock", "Stock Policy"),
      cell: (item) =>
        item.allowNegativeStock ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
            {t("lookups.pages.warehouses.negativeAllowed", "NEGATIVE ALLOWED")}
          </span>
        ) : (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
            {t("lookups.pages.warehouses.strictPositive", "STRICT POSITIVE")}
          </span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t("lookups.pages.warehouses.title", "Warehouses Network")}
        description={t(
          "lookups.pages.warehouses.description",
          "Physical inventory facilities organized under operating branches with negative stock control policies.",
        )}
        breadcrumbs={[
          {
            label: t("lookups.navigation.lookups", "Lookups"),
            href: "/lookups",
          },
          { label: t("lookups.categories.warehouse", "Warehouse") },
          { label: t("lookups.pages.warehouses.title", "Warehouses") },
        ]}
        actionLabel={
          canCreate
            ? t("lookups.pages.warehouses.actionLabel", "New Warehouse")
            : undefined
        }
        onAction={canCreate ? handleOpenCreate : undefined}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t(
          "lookups.pages.warehouses.searchPlaceholder",
          "Search warehouses by code, name, branch, or type...",
        )}
        searchFields={[
          "warehouseCode",
          "name",
          "branchName",
          "warehouseTypeName",
          "warehouseStatusName",
        ]}
        onCreateNew={canCreate ? handleOpenCreate : undefined}
        createButtonLabel={t(
          "lookups.pages.warehouses.createButton",
          "Add Warehouse",
        )}
        renderRowActions={(item) => (
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleOpenView(item)}
              title={t(
                "lookups.pages.warehouses.viewDetails",
                "View Warehouse Details",
              )}
              className="h-7 w-7 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>

            {canUpdate && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleOpenEdit(item)}
                title={t("lookups.pages.warehouses.editAction", "Edit Warehouse")}
                className="h-7 w-7 text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Edit2 className="h-3.5 w-3.5" />
              </Button>
            )}

            {canDelete && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleOpenDelete(item)}
                title={t(
                  "lookups.pages.warehouses.deleteAction",
                  "Delete Warehouse",
                )}
                className="h-7 w-7 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </>
        )}
      />

      <WarehouseDetailsDialog
        isOpen={isViewOpen}
        onClose={() => setIsViewOpen(false)}
        warehouseId={viewingWarehouseId}
        canUpdate={canUpdate}
        canDelete={canDelete}
        onOpenEdit={(wh) => handleOpenEdit(wh)}
        onOpenDelete={(wh) => handleOpenDelete(wh)}
      />

      <WarehouseFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        mode={formMode}
        warehouse={editingWarehouse}
        branches={branches.map((b: any) => ({
          id: String(b.id),
          branchCode: String(b.branchCode ?? ""),
          name: String(b.name ?? ""),
        }))}
        types={types}
        statuses={statuses}
      />

      <WarehouseDeleteDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        warehouse={deletingWarehouse}
        canUpdate={canUpdate}
        onOpenEdit={(wh) => handleOpenEdit(wh)}
      />
    </div>
  );
}
