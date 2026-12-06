import React, { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  Upload,
  Download,
  ArrowLeft,
  FileSpreadsheet,
  CheckCircle2,
  RefreshCw,
  Filter,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BulkImportWizard } from "@/modules/products/components/BulkImportWizard";
import { useExportCatalog } from "@/modules/products/hooks/useImportExport";
import { useCategoryTree } from "@/modules/products/hooks/useProductCategories";

export const Route = createFileRoute("/products/import-export")({
  component: ImportExportPage,
});

function ImportExportPage() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<"IMPORT" | "EXPORT">("IMPORT");
  const [exportCategoryId, setExportCategoryId] = useState("");
  const [exportSuccessMessage, setExportSuccessMessage] = useState<
    string | null
  >(null);

  const { data: categories = [] } = useCategoryTree();
  const exportMutation = useExportCatalog();

  const handleExport = async () => {
    setExportSuccessMessage(null);
    try {
      const res = await exportMutation.mutateAsync({
        format: "csv",
        categoryId: exportCategoryId || undefined,
      });

      const blob = new Blob([res.csvContent], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const dateStr = new Date().toISOString().split("T")[0];
      link.setAttribute("download", `catalog_export_${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setExportSuccessMessage(
        t("products.importExportPage.exportSuccess", { count: res.rowCount }),
      );
    } catch (err: any) {
      alert(err?.message || t("products.importExportPage.exportError"));
    }
  };

  return (
    <div className="space-y-6 p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b pb-6">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm" className="h-9 w-9 p-0">
            <Link to="/products">
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {t("products.importExportPage.title")}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("products.importExportPage.subtitle")}
            </p>
          </div>
        </div>

        {/* Tab Toggle */}
        <div className="flex items-center rounded-lg border bg-muted p-1">
          <button
            type="button"
            onClick={() => setActiveTab("IMPORT")}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "IMPORT"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            {t("products.importExportPage.bulkImport")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("EXPORT")}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "EXPORT"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            {t("products.importExportPage.catalogExport")}
          </button>
        </div>
      </div>

      {/* Content based on Active Tab */}
      {activeTab === "IMPORT" ? (
        <BulkImportWizard />
      ) : (
        <Card className="p-6 space-y-6">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-primary" />
              {t("products.importExportPage.exportDataset")}
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              {t("products.importExportPage.exportDesc")}
            </p>
          </div>

          {exportSuccessMessage && (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 text-sm text-emerald-600">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{exportSuccessMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">
                {t("products.importExportPage.filterCategory")}
              </label>
              <select
                value={exportCategoryId}
                onChange={(e) => setExportCategoryId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">
                  {t("products.importExportPage.allCategories")}
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2">
            <Button
              onClick={handleExport}
              disabled={exportMutation.isPending}
              className="gap-2"
            >
              {exportMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  {t("products.importExportPage.generating")}
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  {t("products.importExportPage.generateDownload")}
                </>
              )}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
