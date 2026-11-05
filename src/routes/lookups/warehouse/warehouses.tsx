import React, { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { LookupPageHeader } from "@/components/lookups/LookupPageHeader";
import {
  LookupDataTable,
  type ColumnDef,
} from "@/components/lookups/LookupDataTable";
import { LookupFormDialog } from "@/components/lookups/LookupFormDialog";
import { Input } from "@/components/ui/input";
import {
  listWarehousesServerFn,
  listWarehouseTypesServerFn,
  listWarehouseStatusesServerFn,
  createWarehouseServerFn,
  updateWarehouseStatusServerFn,
} from "@/modules/warehouse/api/warehouse.server";
import { listBranchesServerFn } from "@/modules/organization/api/organization.server";

export const Route = createFileRoute("/lookups/warehouse/warehouses")({
  component: WarehousesPage,
});

interface WarehouseRecord {
  id: string;
  branchId: string;
  branchName: string;
  warehouseCode: string;
  name: string;
  description?: string | null;
  warehouseTypeId: number;
  warehouseTypeName: string;
  warehouseStatusId: number;
  warehouseStatusName: string;
  isOperational: boolean;
  allowNegativeStock: boolean;
  createdAt?: string;
}

function WarehousesPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<WarehouseRecord[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [types, setTypes] = useState<any[]>([]);
  const [statuses, setStatuses] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    branchId: "",
    warehouseCode: "",
    name: "",
    warehouseTypeId: 1,
    warehouseStatusId: 1,
    description: "",
    allowNegativeStock: false,
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [whList, branchList, typeList, statusList] = await Promise.all([
        listWarehousesServerFn({}),
        listBranchesServerFn({}),
        listWarehouseTypesServerFn({ data: true }),
        listWarehouseStatusesServerFn(),
      ]);

      setData(whList);
      setBranches(branchList);
      setTypes(typeList);
      setStatuses(statusList);
      if (branchList.length > 0 && !formData.branchId) {
        setFormData((prev) => ({
          ...prev,
          branchId: branchList[0].id,
          warehouseTypeId: typeList[0]?.id ?? 1,
          warehouseStatusId: statusList[0]?.id ?? 1,
        }));
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenCreate = () => {
    setFormData({
      branchId: branches[0]?.id ? String(branches[0].id) : "",
      warehouseCode: "",
      name: "",
      warehouseTypeId: types[0]?.id ?? 1,
      warehouseStatusId: statuses[0]?.id ?? 1,
      description: "",
      allowNegativeStock: false,
    });
    setFormError(null);
    setIsDialogOpen(true);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setFormError(null);
    try {
      await createWarehouseServerFn({
        data: {
          branchId: formData.branchId,
          warehouseCode: formData.warehouseCode.trim().toUpperCase(),
          name: formData.name.trim(),
          warehouseTypeId: Number(formData.warehouseTypeId),
          warehouseStatusId: Number(formData.warehouseStatusId),
          description: formData.description
            ? formData.description.trim()
            : null,
          allowNegativeStock: formData.allowNegativeStock,
        },
      });
      setIsDialogOpen(false);
      loadData();
    } catch (err: any) {
      setFormError(
        err?.message ||
          t(
            "lookups.pages.warehouses.errorCreate",
            "Failed to create warehouse",
          ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: ColumnDef<WarehouseRecord>[] = [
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
      header: t("lookups.pages.warehouses.colStatus", "Status"),
      accessorKey: "warehouseStatusName",
      sortable: true,
      cell: (item) => (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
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
        actionLabel={t("lookups.pages.warehouses.actionLabel", "New Warehouse")}
        onAction={handleOpenCreate}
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
        ]}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t(
          "lookups.pages.warehouses.createButton",
          "Add Warehouse",
        )}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t("lookups.pages.warehouses.dialogTitle", "Create Warehouse")}
        description={t(
          "lookups.pages.warehouses.dialogDesc",
          "Establish a physical facility belonging strictly to an enterprise branch.",
        )}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t(
          "lookups.pages.warehouses.submitLabel",
          "Create Warehouse",
        )}
        maxWidth="lg"
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t(
                "lookups.pages.warehouses.operatingBranch",
                "Operating Branch",
              )}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.branchId}
              onChange={(e) =>
                setFormData({ ...formData, branchId: e.target.value })
              }
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.branchCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t("lookups.pages.warehouses.warehouseCode", "Warehouse Code")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t(
                "lookups.pages.warehouses.placeholderCode",
                "e.g. WH-EAST-01",
              )}
              value={formData.warehouseCode}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  warehouseCode: e.target.value.toUpperCase(),
                })
              }
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t("lookups.pages.warehouses.warehouseName", "Warehouse Name")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t(
                "lookups.pages.warehouses.placeholderName",
                "e.g. Eastern Region Automated Hub",
              )}
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t("lookups.pages.warehouses.warehouseType", "Warehouse Type")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.warehouseTypeId}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  warehouseTypeId: Number(e.target.value),
                })
              }
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {types.map((tItem) => (
                <option key={tItem.id} value={tItem.id}>
                  {tItem.name} ({tItem.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t(
                "lookups.pages.warehouses.initialStatus",
                "Initial Operational Status",
              )}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.warehouseStatusId}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  warehouseStatusId: Number(e.target.value),
                })
              }
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {statuses.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t("common.description", "Description")}
            </label>
            <Input
              type="text"
              placeholder={t(
                "lookups.pages.warehouses.placeholderDesc",
                "Facility address notes, total capacity, square footage...",
              )}
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              className="text-xs"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <input
            type="checkbox"
            id="wh-neg-stock"
            checked={formData.allowNegativeStock}
            onChange={(e) =>
              setFormData({ ...formData, allowNegativeStock: e.target.checked })
            }
            className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
          />
          <label
            htmlFor="wh-neg-stock"
            className="text-xs text-slate-700 dark:text-slate-300"
          >
            {t(
              "lookups.pages.warehouses.allowNegativeDesc",
              "Allow negative inventory balance (Disable strict on-hand stock validation)",
            )}
          </label>
        </div>
      </LookupFormDialog>
    </div>
  );
}
