import React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Package, Layers, Tag, FileSpreadsheet, Plus } from "lucide-react";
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
          <Link to="/products/categories">
            <Button variant="outline" size="sm" className="gap-2">
              <Layers className="h-4 w-4" />
              {t("products.categoriesBtn")}
            </Button>
          </Link>
          <Link to="/products/brands">
            <Button variant="outline" size="sm" className="gap-2">
              <Tag className="h-4 w-4" />
              {t("products.brandsBtn")}
            </Button>
          </Link>
          <Link to="/products/import-export">
            <Button variant="outline" size="sm" className="gap-2">
              <FileSpreadsheet className="h-4 w-4" />
              {t("products.importExportBtn")}
            </Button>
          </Link>
          <Link to="/products/new">
            <Button size="sm" className="gap-2">
              <Plus className="h-4 w-4" />
              {t("products.newProductBtn")}
            </Button>
          </Link>
        </div>
      </div>

      {/* Main Table */}
      <ProductCatalogTable />
    </div>
  );
}
