import React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Package, Layers, Tag, FileSpreadsheet, Download, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductCatalogTable } from "@/modules/products/components/ProductCatalogTable";

export const Route = createFileRoute("/products/")({
  component: ProductsListPage,
});

function ProductsListPage() {
  const { t } = useTranslation();

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Package className="h-6 w-6 text-primary" />
            {t("products.masterCatalog")}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("products.masterSubtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button asChild variant="outline" size="sm" className="gap-2">
            <Link to="/products/categories">
              <Layers className="h-4 w-4" aria-hidden="true" />
              {t("products.categoriesBtn")}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-2">
            <Link to="/products/brands">
              <Tag className="h-4 w-4" aria-hidden="true" />
              {t("products.brandsBtn")}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-2">
            <Link to="/products/import-export" search={{ tab: "export" }}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t("products.exportBtn")}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-2">
            <Link to="/products/import-export">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              {t("products.importExportBtn")}
            </Link>
          </Button>
          <Button asChild size="sm" className="gap-2">
            <Link to="/products/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("products.newProductBtn")}
            </Link>
          </Button>
        </div>
      </div>

      {/* Main Table */}
      <ProductCatalogTable />
    </div>
  );
}
