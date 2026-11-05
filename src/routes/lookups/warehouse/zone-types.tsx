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
  listWarehouseZoneTypesServerFn,
  createWarehouseZoneTypeServerFn,
} from "@/modules/warehouse/api/warehouse.server";

export const Route = createFileRoute("/lookups/warehouse/zone-types")({
  component: WarehouseZoneTypesPage,
});

interface ZoneTypeRecord {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  isActive: boolean;
}

function WarehouseZoneTypesPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<ZoneTypeRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    code: "",
    name: "",
    description: "",
    isActive: true,
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const result = await listWarehouseZoneTypesServerFn({});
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
    setFormData({ code: "", name: "", description: "", isActive: true });
    setFormError(null);
    setIsDialogOpen(true);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setFormError(null);
    try {
      await createWarehouseZoneTypeServerFn({
        data: {
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          description: formData.description
            ? formData.description.trim()
            : null,
          isActive: formData.isActive,
        },
      });
      setIsDialogOpen(false);
      loadData();
    } catch (err: any) {
      setFormError(
        err?.message ||
          t(
            "lookups.pages.zoneTypes.errorCreate",
            "Failed to create zone type",
          ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: ColumnDef<ZoneTypeRecord>[] = [
    {
      header: t("lookups.pages.zoneTypes.colCode", "Code"),
      accessorKey: "code",
      sortable: true,
      className: "font-mono font-semibold",
    },
    {
      header: t("lookups.pages.zoneTypes.colName", "Zone Type Name"),
      accessorKey: "name",
      sortable: true,
    },
    {
      header: t("lookups.pages.zoneTypes.colDescription", "Description"),
      accessorKey: "description",
      cell: (item) =>
        item.description || <span className="text-slate-400">—</span>,
    },
    {
      header: t("lookups.pages.zoneTypes.colStatus", "Status"),
      accessorKey: "isActive",
      sortable: true,
    },
  ];

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t("lookups.pages.zoneTypes.title", "Warehouse Zone Types")}
        description={t(
          "lookups.pages.zoneTypes.description",
          "Functional area classifications within warehouse facilities (Receiving, Staging, Reserve Storage, Picking, Packing, Shipping, Quarantine).",
        )}
        breadcrumbs={[
          {
            label: t("lookups.navigation.lookups", "Lookups"),
            href: "/lookups",
          },
          { label: t("lookups.categories.warehouse", "Warehouse") },
          { label: t("lookups.pages.zoneTypes.title", "Zone Types") },
        ]}
        actionLabel={t("lookups.pages.zoneTypes.actionLabel", "New Zone Type")}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t(
          "lookups.pages.zoneTypes.searchPlaceholder",
          "Search zone types by code or name...",
        )}
        searchFields={["code", "name", "description"]}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t(
          "lookups.pages.zoneTypes.createButton",
          "Add Zone Type",
        )}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t("lookups.pages.zoneTypes.dialogTitle", "Create Zone Type")}
        description={t(
          "lookups.pages.zoneTypes.dialogDesc",
          "Define a functional warehouse operational area category.",
        )}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t(
          "lookups.pages.zoneTypes.submitLabel",
          "Create Zone Type",
        )}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t("lookups.pages.zoneTypes.typeCode", "Zone Type Code")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. CROSS_DOCK"
              value={formData.code}
              onChange={(e) =>
                setFormData({ ...formData, code: e.target.value.toUpperCase() })
              }
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t("lookups.pages.zoneTypes.displayName", "Display Name")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Cross-Docking Transshipment Area"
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
              {t("common.description", "Description")}
            </label>
            <Input
              type="text"
              placeholder="Operational description or material handling rules..."
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="zt-active"
              checked={formData.isActive}
              onChange={(e) =>
                setFormData({ ...formData, isActive: e.target.checked })
              }
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label
              htmlFor="zt-active"
              className="text-xs text-slate-700 dark:text-slate-300"
            >
              {t(
                "lookups.pages.zoneTypes.activeType",
                "Active zone classification",
              )}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  );
}
