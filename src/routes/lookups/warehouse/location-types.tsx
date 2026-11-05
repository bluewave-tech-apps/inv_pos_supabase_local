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
  listStorageLocationTypesServerFn,
  createStorageLocationTypeServerFn,
} from "@/modules/warehouse/api/warehouse.server";

export const Route = createFileRoute("/lookups/warehouse/location-types")({
  component: LocationTypesPage,
});

interface LocationTypeRecord {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  isActive: boolean;
}

function LocationTypesPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<LocationTypeRecord[]>([]);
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
      const result = await listStorageLocationTypesServerFn({});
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
      await createStorageLocationTypeServerFn({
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
            "lookups.pages.locationTypes.errorCreate",
            "Failed to create location type",
          ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: ColumnDef<LocationTypeRecord>[] = [
    {
      header: t("lookups.pages.locationTypes.colCode", "Code"),
      accessorKey: "code",
      sortable: true,
      className: "font-mono font-semibold",
    },
    {
      header: t("lookups.pages.locationTypes.colName", "Location Type Name"),
      accessorKey: "name",
      sortable: true,
    },
    {
      header: t("lookups.pages.locationTypes.colDescription", "Description"),
      accessorKey: "description",
      cell: (item) =>
        item.description || <span className="text-slate-400">—</span>,
    },
    {
      header: t("lookups.pages.locationTypes.colStatus", "Status"),
      accessorKey: "isActive",
      sortable: true,
    },
  ];

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t("lookups.pages.locationTypes.title", "Storage Location Types")}
        description={t(
          "lookups.pages.locationTypes.description",
          "Physical slot types for warehouse topology (Aisle, Rack, Shelf, Bin, Pallet Position, Bulk Floor Area).",
        )}
        breadcrumbs={[
          {
            label: t("lookups.navigation.lookups", "Lookups"),
            href: "/lookups",
          },
          { label: t("lookups.categories.warehouse", "Warehouse") },
          { label: t("lookups.pages.locationTypes.title", "Location Types") },
        ]}
        actionLabel={t(
          "lookups.pages.locationTypes.actionLabel",
          "New Location Type",
        )}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t(
          "lookups.pages.locationTypes.searchPlaceholder",
          "Search location types by code or name...",
        )}
        searchFields={["code", "name", "description"]}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t(
          "lookups.pages.locationTypes.createButton",
          "Add Location Type",
        )}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t(
          "lookups.pages.locationTypes.dialogTitle",
          "Create Location Type",
        )}
        description={t(
          "lookups.pages.locationTypes.dialogDesc",
          "Define a physical storage coordinate tier or slot category.",
        )}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t(
          "lookups.pages.locationTypes.submitLabel",
          "Create Location Type",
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
              {t("lookups.pages.locationTypes.typeCode", "Type Code")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. FLOW_RACK"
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
              {t("lookups.pages.locationTypes.displayName", "Display Name")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Carton Flow Gravity Rack"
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
              placeholder="Dimensional characteristics or storage capabilities..."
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
              id="lt-active"
              checked={formData.isActive}
              onChange={(e) =>
                setFormData({ ...formData, isActive: e.target.checked })
              }
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label
              htmlFor="lt-active"
              className="text-xs text-slate-700 dark:text-slate-300"
            >
              {t(
                "lookups.pages.locationTypes.activeType",
                "Active location type",
              )}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  );
}
