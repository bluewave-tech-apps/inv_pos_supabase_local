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
  listWarehouseZonesServerFn,
  listStorageLocationTypesServerFn,
  listStorageLocationsServerFn,
  createWarehouseLocationServerFn,
  getWarehouseLocationTreeServerFn,
} from "@/modules/warehouse/api/warehouse.server";
import {
  Layers,
  ListTree,
  Table as TableIcon,
  Box,
  Weight,
} from "lucide-react";

export const Route = createFileRoute("/lookups/warehouse/locations")({
  component: StorageLocationsPage,
});

interface StorageLocationRecord {
  id: string;
  warehouseId: string;
  warehouseName: string;
  zoneId: string | null;
  zoneName: string | null;
  parentLocationId: string | null;
  parentLocationCode: string | null;
  locationTypeId: number;
  locationTypeName: string;
  locationCode: string;
  name: string | null;
  maxWeight: number | null;
  maxVolume: number | null;
  isActive: boolean;
  createdAt?: string;
}

function StorageLocationsPage() {
  const { t } = useTranslation();
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>("");
  const [zones, setZones] = useState<any[]>([]);
  const [locationTypes, setLocationTypes] = useState<any[]>([]);
  const [data, setData] = useState<StorageLocationRecord[]>([]);
  const [treeData, setTreeData] = useState<any[]>([]);
  const [viewMode, setViewMode] = useState<"table" | "tree">("table");
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    warehouseId: "",
    zoneId: "",
    parentLocationId: "",
    locationTypeId: 1,
    locationCode: "",
    name: "",
    maxWeight: "",
    maxVolume: "",
    isActive: true,
  });

  const loadData = async (warehouseId?: string) => {
    setIsLoading(true);
    try {
      const [whList, types] = await Promise.all([
        listWarehousesServerFn({}),
        listStorageLocationTypesServerFn({ data: true }),
      ]);

      setWarehouses(whList);
      setLocationTypes(types);

      const wId = warehouseId || (whList.length > 0 ? whList[0].id : "");
      setSelectedWarehouseId(wId);

      if (wId) {
        const [zonesList, locs, tree] = await Promise.all([
          listWarehouseZonesServerFn({ data: wId }),
          listStorageLocationsServerFn({ data: wId }),
          getWarehouseLocationTreeServerFn({
            data: { warehouseId: wId },
          }).catch(() => []),
        ]);
        setZones(zonesList);
        setData(locs);
        setTreeData(tree);
      } else {
        setZones([]);
        setData([]);
        setTreeData([]);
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

  const handleWarehouseChange = async (wId: string) => {
    setSelectedWarehouseId(wId);
    setIsLoading(true);
    try {
      const [zonesList, locs, tree] = await Promise.all([
        listWarehouseZonesServerFn({ data: wId }),
        listStorageLocationsServerFn({ data: wId }),
        getWarehouseLocationTreeServerFn({ data: { warehouseId: wId } }).catch(
          () => [],
        ),
      ]);
      setZones(zonesList);
      setData(locs);
      setTreeData(tree);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenCreate = () => {
    setFormData({
      warehouseId: selectedWarehouseId,
      zoneId: zones[0]?.id ? String(zones[0].id) : "",
      parentLocationId: "",
      locationTypeId: locationTypes[0]?.id ?? 1,
      locationCode: "",
      name: "",
      maxWeight: "",
      maxVolume: "",
      isActive: true,
    });
    setFormError(null);
    setIsDialogOpen(true);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setFormError(null);
    try {
      await createWarehouseLocationServerFn({
        data: {
          warehouseId: formData.warehouseId,
          zoneId: formData.zoneId ? formData.zoneId : null,
          parentLocationId: formData.parentLocationId
            ? formData.parentLocationId
            : null,
          locationTypeId: Number(formData.locationTypeId),
          locationCode: formData.locationCode.trim().toUpperCase(),
          name: formData.name ? formData.name.trim() : null,
          maxWeight: formData.maxWeight ? Number(formData.maxWeight) : null,
          maxVolume: formData.maxVolume ? Number(formData.maxVolume) : null,
          isActive: formData.isActive,
        },
      });
      setIsDialogOpen(false);
      loadData(formData.warehouseId);
    } catch (err: any) {
      setFormError(
        err?.message ||
          t(
            "lookups.pages.locations.errorCreate",
            "Failed to create storage location",
          ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: ColumnDef<StorageLocationRecord>[] = [
    {
      header: t("lookups.pages.locations.colBarcode", "Location Code"),
      accessorKey: "locationCode",
      sortable: true,
      className: "font-mono font-bold text-amber-600 dark:text-amber-400",
    },
    {
      header: t("lookups.pages.locations.colName", "Location Name"),
      accessorKey: "name",
      sortable: true,
      cell: (item) =>
        item.name || (
          <span className="text-slate-400 italic font-mono text-[11px]">
            {item.locationCode}
          </span>
        ),
    },
    {
      header: t("lookups.pages.locations.colType", "Tier / Type"),
      accessorKey: "locationTypeName",
      sortable: true,
    },
    {
      header: t("lookups.pages.locations.colZone", "Zone"),
      accessorKey: "zoneName",
      sortable: true,
      cell: (item) =>
        item.zoneName ? (
          <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
            <Layers className="h-3 w-3 text-sky-500" />
            {item.zoneName}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      header: t("lookups.pages.locations.colCoordinates", "Parent Coordinate"),
      accessorKey: "parentLocationCode",
      cell: (item) =>
        item.parentLocationCode ? (
          <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
            {item.parentLocationCode}
          </span>
        ) : (
          <span className="text-slate-400 italic">
            {t("lookups.pages.locations.noneRoot", "None (Root)")}
          </span>
        ),
    },
    {
      header: t("lookups.pages.locations.colMaxWeight", "Capacity Limits"),
      cell: (item) => (
        <div className="flex items-center gap-2 text-[11px] font-mono">
          {item.maxWeight != null && (
            <span
              className="flex items-center gap-0.5 text-slate-600 dark:text-slate-400"
              title={t("lookups.pages.locations.maxWeightTitle", "Max Weight")}
            >
              <Weight className="h-3 w-3 text-amber-500" />
              {item.maxWeight} kg
            </span>
          )}
          {item.maxVolume != null && (
            <span
              className="flex items-center gap-0.5 text-slate-600 dark:text-slate-400"
              title={t("lookups.pages.locations.maxVolumeTitle", "Max Volume")}
            >
              <Box className="h-3 w-3 text-sky-500" />
              {item.maxVolume} m³
            </span>
          )}
          {item.maxWeight == null && item.maxVolume == null && (
            <span className="text-slate-400">
              {t("lookups.pages.locations.unrestricted", "Unrestricted")}
            </span>
          )}
        </div>
      ),
    },
    {
      header: t("lookups.pages.locations.colStatus", "Status"),
      accessorKey: "isActive",
      sortable: true,
    },
  ];

  const renderTreeNodes = (nodes: any[], depth = 0) => {
    return (
      <div className="space-y-1">
        {nodes.map((node) => (
          <div key={node.id} className="space-y-1">
            <div
              className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] hover:bg-slate-50 dark:hover:bg-[#161d2c] transition-colors"
              style={{ marginLeft: `${depth * 24}px` }}
            >
              <div className="flex items-center gap-2.5">
                <Box className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                  {node.locationCode}
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {node.name || node.locationCode}
                </span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                  {t("lookups.pages.locations.typeId", "Type ID:")}{" "}
                  {node.locationTypeId}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono text-slate-500">
                {node.maxWeight && <span>{node.maxWeight} kg</span>}
                {node.maxVolume && <span>{node.maxVolume} m³</span>}
              </div>
            </div>
            {node.children &&
              node.children.length > 0 &&
              renderTreeNodes(node.children, depth + 1)}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t(
          "lookups.pages.locations.title",
          "Warehouse Storage Locations",
        )}
        description={t(
          "lookups.pages.locations.description",
          "Physical slot coordinate hierarchy (Aisle → Rack → Shelf → Bin) with volume and weight load capacity limits.",
        )}
        breadcrumbs={[
          {
            label: t("lookups.navigation.lookups", "Lookups"),
            href: "/lookups",
          },
          { label: t("lookups.categories.warehouse", "Warehouse") },
          { label: t("lookups.pages.locations.title", "Storage Locations") },
        ]}
        actionLabel={t("lookups.pages.locations.actionLabel", "New Location")}
        onAction={handleOpenCreate}
      >
        <div className="flex rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-[#161d2c] text-xs">
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
              viewMode === "table"
                ? "bg-white dark:bg-[#20293a] text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <TableIcon className="h-3.5 w-3.5" />
            {t("lookups.pages.locations.viewTable", "Table")}
          </button>
          <button
            type="button"
            onClick={() => setViewMode("tree")}
            className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
              viewMode === "tree"
                ? "bg-white dark:bg-[#20293a] text-amber-600 dark:text-amber-400 shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <ListTree className="h-3.5 w-3.5" />
            {t("lookups.pages.locations.viewTree", "Location Coordinates Tree")}
          </button>
        </div>
      </LookupPageHeader>

      {/* Warehouse Selector Filter */}
      <div className="flex items-center gap-3 bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t("lookups.pages.locations.filterFacility", "Warehouse Facility:")}
        </label>
        <select
          value={selectedWarehouseId}
          onChange={(e) => handleWarehouseChange(e.target.value)}
          className="flex h-8 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs min-w-56"
        >
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.warehouseCode})
            </option>
          ))}
        </select>
        <span className="text-[11px] text-slate-400 italic">
          {t(
            "lookups.pages.locations.boundaryNote",
            "(Composite foreign keys strictly enforce same-warehouse boundary isolation)",
          )}
        </span>
      </div>

      {viewMode === "table" ? (
        <LookupDataTable
          columns={columns}
          data={data}
          isLoading={isLoading}
          searchPlaceholder={t(
            "lookups.pages.locations.searchPlaceholder",
            "Search locations by code, name, zone, or tier...",
          )}
          searchFields={[
            "locationCode",
            "name",
            "zoneName",
            "locationTypeName",
          ]}
          onCreateNew={handleOpenCreate}
          createButtonLabel={t(
            "lookups.pages.locations.createButton",
            "Add Location",
          )}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1420] p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
            <ListTree className="h-4 w-4 text-amber-500" />
            {t(
              "lookups.pages.locations.treeHeader",
              "Physical Location Coordinates Tree",
            )}
          </h3>
          {treeData.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              {t(
                "lookups.pages.locations.noLocations",
                "No locations mapped for this warehouse",
              )}
            </p>
          ) : (
            renderTreeNodes(treeData)
          )}
        </div>
      )}

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t(
          "lookups.pages.locations.dialogTitle",
          "Create Storage Location",
        )}
        description={t(
          "lookups.pages.locations.dialogDesc",
          "Establish a physical location coordinate strictly bound to the selected warehouse.",
        )}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t(
          "lookups.pages.locations.submitLabel",
          "Create Location",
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
                "lookups.pages.locations.warehouseFacility",
                "Warehouse Facility",
              )}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.warehouseId}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  warehouseId: e.target.value,
                  parentLocationId: "",
                  zoneId: "",
                })
              }
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.warehouseCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t(
                "lookups.pages.locations.warehouseZone",
                "Warehouse Zone (Optional)",
              )}
            </label>
            <select
              value={formData.zoneId}
              onChange={(e) =>
                setFormData({ ...formData, zoneId: e.target.value })
              }
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              <option value="">
                {t(
                  "lookups.pages.locations.facilityGeneralArea",
                  "None (Facility General Area)",
                )}
              </option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} ({z.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t(
                "lookups.pages.locations.parentCoordinate",
                "Parent Coordinate (Must be same warehouse)",
              )}
            </label>
            <select
              value={formData.parentLocationId}
              onChange={(e) =>
                setFormData({ ...formData, parentLocationId: e.target.value })
              }
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              <option value="">
                {t(
                  "lookups.pages.locations.topTierOption",
                  "None (Top-Tier Aisle / Area)",
                )}
              </option>
              {data.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.locationCode} - {l.name || l.locationTypeName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t(
                "lookups.pages.locations.coordinateCode",
                "Location Coordinate Code",
              )}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. A01-R02-S03-B04"
              value={formData.locationCode}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  locationCode: e.target.value.toUpperCase(),
                })
              }
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t("lookups.pages.locations.tierType", "Coordinate Tier Type")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.locationTypeId}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  locationTypeId: Number(e.target.value),
                })
              }
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {locationTypes.map((lt) => (
                <option key={lt.id} value={lt.id}>
                  {lt.name} ({lt.code})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t(
                "lookups.pages.locations.humanReadableName",
                "Human-Readable Name",
              )}
            </label>
            <Input
              type="text"
              placeholder="e.g. Row 1 Cold Rack Top Shelf Bin 4"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t(
                "lookups.pages.locations.maxWeightKg",
                "Maximum Weight Capacity (kg)",
              )}
            </label>
            <Input
              type="number"
              step="0.001"
              min="0"
              placeholder="e.g. 1500.000"
              value={formData.maxWeight}
              onChange={(e) =>
                setFormData({ ...formData, maxWeight: e.target.value })
              }
              className="font-mono text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t(
                "lookups.pages.locations.maxVolumeM3",
                "Maximum Volume Capacity (m³)",
              )}
            </label>
            <Input
              type="number"
              step="0.001"
              min="0"
              placeholder="e.g. 4.250"
              value={formData.maxVolume}
              onChange={(e) =>
                setFormData({ ...formData, maxVolume: e.target.value })
              }
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <input
            type="checkbox"
            id="loc-active"
            checked={formData.isActive}
            onChange={(e) =>
              setFormData({ ...formData, isActive: e.target.checked })
            }
            className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
          />
          <label
            htmlFor="loc-active"
            className="text-xs text-slate-700 dark:text-slate-300"
          >
            {t(
              "lookups.pages.locations.activeCoordinate",
              "Active storage coordinate available for putaway and picking",
            )}
          </label>
        </div>
      </LookupFormDialog>
    </div>
  );
}
