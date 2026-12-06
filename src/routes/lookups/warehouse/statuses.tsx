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
  listWarehouseStatusesServerFn,
  createWarehouseStatusServerFn,
} from "@/modules/warehouse/api/warehouse.server";

export const Route = createFileRoute("/lookups/warehouse/statuses")({
  component: WarehouseStatusesPage,
});

interface WarehouseStatusRecord {
  id: number;
  code: string;
  name: string;
  isActive: boolean;
}

function WarehouseStatusesPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<WarehouseStatusRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    code: "",
    name: "",
    isActive: true,
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const result = await listWarehouseStatusesServerFn({
        data: { includeSystemDeleted: true },
      });
      setData(result);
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
    setFormData({ code: "", name: "", isActive: true });
    setFormError(null);
    setIsDialogOpen(true);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setFormError(null);
    try {
      await createWarehouseStatusServerFn({
        data: {
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          isActive: formData.isActive,
        },
      });
      setIsDialogOpen(false);
      loadData();
    } catch (err: any) {
      setFormError(
        err?.message ||
          t(
            "lookups.pages.warehouseStatuses.errorCreate",
            "Failed to create warehouse status",
          ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: ColumnDef<WarehouseStatusRecord>[] = [
    {
      header: t("lookups.pages.warehouseStatuses.colCode", "Code"),
      accessorKey: "code",
      sortable: true,
      className: "font-mono font-semibold",
    },
    {
      header: t("lookups.pages.warehouseStatuses.colName", "Status Label"),
      accessorKey: "name",
      sortable: true,
      cell: (item) => (
        <div className="flex items-center gap-2">
          <span>{item.name}</span>
          {item.code === "DELETED" && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              {t("common.systemReserved", "SYSTEM")}
            </span>
          )}
        </div>
      ),
    },
    {
      header: t(
        "lookups.pages.warehouseStatuses.colStatus",
        "Operational Status",
      ),
      accessorKey: "isActive",
      sortable: true,
    },
  ];

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t("lookups.pages.warehouseStatuses.title", "Warehouse Statuses")}
        description={t(
          "lookups.pages.warehouseStatuses.description",
          "Lifecycle statuses governing warehouse operations (e.g. DRAFT, ACTIVE, INACTIVE, PERMANENTLY_CLOSED).",
        )}
        breadcrumbs={[
          {
            label: t("lookups.navigation.lookups", "Lookups"),
            href: "/lookups",
          },
          { label: t("lookups.categories.warehouse", "Warehouse") },
          {
            label: t(
              "lookups.pages.warehouseStatuses.title",
              "Warehouse Statuses",
            ),
          },
        ]}
        actionLabel={t(
          "lookups.pages.warehouseStatuses.actionLabel",
          "New Status",
        )}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t(
          "lookups.pages.warehouseStatuses.searchPlaceholder",
          "Search warehouse statuses by code or name...",
        )}
        searchFields={["code", "name"]}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t(
          "lookups.pages.warehouseStatuses.createButton",
          "Add Status",
        )}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t(
          "lookups.pages.warehouseStatuses.dialogTitle",
          "Create Warehouse Status",
        )}
        description={t(
          "lookups.pages.warehouseStatuses.dialogDesc",
          "Define a lifecycle status for warehouse network facilities.",
        )}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t(
          "lookups.pages.warehouseStatuses.submitLabel",
          "Create Status",
        )}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t("lookups.pages.warehouseStatuses.statusCode", "Status Code")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t("lookups.pages.warehouseStatuses.placeholderCode")}
              value={formData.code}
              onChange={(e) =>
                setFormData({ ...formData, code: e.target.value.toUpperCase() })
              }
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t("lookups.pages.warehouseStatuses.displayName", "Display Name")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t("lookups.pages.warehouseStatuses.placeholderName")}
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              required
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="ws-active"
              checked={formData.isActive}
              onChange={(e) =>
                setFormData({ ...formData, isActive: e.target.checked })
              }
              className="rounded border-slate-300 text-amber-500 focus:ring-ring"
            />
            <label
              htmlFor="ws-active"
              className="text-xs text-muted-foreground"
            >
              {t(
                "lookups.pages.warehouseStatuses.activeStatus",
                "Operational (allows stock storage and picking)",
              )}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  );
}
