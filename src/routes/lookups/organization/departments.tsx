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
import { DependentSelect } from "@/components/lookups/DependentSelect";
import { Building, GitFork, ListTree, Table as TableIcon } from "lucide-react";
import {
  listBranchesServerFn,
  listDepartmentsServerFn,
  createDepartmentServerFn,
  getDepartmentTreeServerFn,
} from "@/modules/organization/api/organization.server";

export const Route = createFileRoute("/lookups/organization/departments")({
  component: DepartmentsPage,
});

interface DepartmentRecord {
  id: string;
  branchId: string;
  branchName: string;
  parentDepartmentId: string | null;
  parentDepartmentName: string | null;
  code: string;
  name: string;
  isActive: boolean;
  createdAt?: string;
}

function DepartmentsPage() {
  const { t } = useTranslation();
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [data, setData] = useState<DepartmentRecord[]>([]);
  const [treeData, setTreeData] = useState<any[]>([]);
  const [viewMode, setViewMode] = useState<"table" | "tree">("table");
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    branchId: "",
    parentDepartmentId: "",
    code: "",
    name: "",
    isActive: true,
  });

  const loadData = async (branchId?: string) => {
    setIsLoading(true);
    try {
      const branchesList = await listBranchesServerFn({});
      setBranches(branchesList);

      const bId =
        branchId || (branchesList.length > 0 ? branchesList[0].id : "");
      setSelectedBranchId(bId);

      if (bId) {
        const [depts, tree] = await Promise.all([
          listDepartmentsServerFn({ data: bId }),
          getDepartmentTreeServerFn({ data: bId }).catch(() => []),
        ]);
        setData(depts);
        setTreeData(tree);
      } else {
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

  const handleBranchChange = async (bId: string) => {
    setSelectedBranchId(bId);
    setIsLoading(true);
    try {
      const [depts, tree] = await Promise.all([
        listDepartmentsServerFn({ data: bId }),
        getDepartmentTreeServerFn({ data: bId }).catch(() => []),
      ]);
      setData(depts);
      setTreeData(tree);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenCreate = () => {
    setFormData({
      branchId: selectedBranchId,
      parentDepartmentId: "",
      code: "",
      name: "",
      isActive: true,
    });
    setFormError(null);
    setIsDialogOpen(true);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setFormError(null);
    try {
      await createDepartmentServerFn({
        data: {
          branchId: formData.branchId,
          parentDepartmentId: formData.parentDepartmentId
            ? formData.parentDepartmentId
            : null,
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          isActive: formData.isActive,
        },
      });
      setIsDialogOpen(false);
      loadData(formData.branchId);
    } catch (err: any) {
      setFormError(err?.message || "Failed to create department");
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: ColumnDef<DepartmentRecord>[] = [
    {
      header: t("lookups.pages.departments.colCode"),
      accessorKey: "code",
      sortable: true,
      className: "font-mono font-semibold",
    },
    {
      header: t("lookups.pages.departments.colName"),
      accessorKey: "name",
      sortable: true,
    },
    {
      header: t("lookups.pages.departments.colBranch"),
      accessorKey: "branchName",
      sortable: true,
    },
    {
      header: t("lookups.pages.departments.fieldParent"),
      accessorKey: "parentDepartmentName",
      cell: (item) =>
        item.parentDepartmentName ? (
          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400">
            <GitFork className="h-3 w-3 text-amber-500" />
            {item.parentDepartmentName}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-600 italic">
            {t("lookups.pages.departments.parentNone")}
          </span>
        ),
    },
    {
      header: t("lookups.pages.departments.colStatus"),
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
                <Building className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                  {node.code}
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {node.name}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                ID: {node.id}
              </span>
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
        title={t("lookups.pages.departments.title")}
        description={t("lookups.pages.departments.description")}
        breadcrumbs={[
          { label: t("lookups.breadcrumbs.lookups"), href: "/lookups" },
          { label: t("lookups.breadcrumbs.organization") },
          { label: t("lookups.pages.departments.title") },
        ]}
        actionLabel={t("lookups.pages.departments.actionLabel")}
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
            {t("lookups.pages.departments.viewTable")}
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
            {t("lookups.pages.departments.viewTree")}
          </button>
        </div>
      </LookupPageHeader>

      {/* Branch Filter Selector */}
      <div className="flex items-center gap-3 bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t("lookups.pages.departments.filterBranch")}
        </label>
        <select
          value={selectedBranchId}
          onChange={(e) => handleBranchChange(e.target.value)}
          className="flex h-8 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs min-w-56"
        >
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.branchCode})
            </option>
          ))}
        </select>
      </div>

      {viewMode === "table" ? (
        <LookupDataTable
          columns={columns}
          data={data}
          isLoading={isLoading}
          searchPlaceholder={t("lookups.pages.departments.searchPlaceholder")}
          searchFields={["code", "name"]}
          onCreateNew={handleOpenCreate}
          createButtonLabel={t("lookups.pages.departments.createButton")}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1420] p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
            <ListTree className="h-4 w-4 text-amber-500" />
            {t("lookups.pages.departments.treeTitle")}
          </h3>
          {treeData.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              {t("lookups.pages.departments.noDepartments")}
            </p>
          ) : (
            renderTreeNodes(treeData)
          )}
        </div>
      )}

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t("lookups.pages.departments.dialogTitle")}
        description={t("lookups.pages.departments.dialogDesc")}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t("lookups.pages.departments.submitLabel")}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t("lookups.pages.departments.fieldBranch")}{" "}
              <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.branchId}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  branchId: e.target.value,
                  parentDepartmentId: "",
                })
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
              {t("lookups.pages.departments.fieldParent")}
            </label>
            <select
              value={formData.parentDepartmentId}
              onChange={(e) =>
                setFormData({ ...formData, parentDepartmentId: e.target.value })
              }
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              <option value="">
                {t("lookups.pages.departments.fieldParentNone")}
              </option>
              {data.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t("lookups.pages.departments.fieldCode")}{" "}
                <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                placeholder="e.g. DEPT-LOG-01"
                value={formData.code}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    code: e.target.value.toUpperCase(),
                  })
                }
                required
                className="font-mono text-xs uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t("lookups.pages.departments.fieldName")}{" "}
                <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                placeholder="e.g. Inbound Receiving & QA"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                required
                className="text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="dept-active"
              checked={formData.isActive}
              onChange={(e) =>
                setFormData({ ...formData, isActive: e.target.checked })
              }
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label
              htmlFor="dept-active"
              className="text-xs text-slate-700 dark:text-slate-300"
            >
              {t("lookups.pages.departments.fieldActive")}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  );
}
