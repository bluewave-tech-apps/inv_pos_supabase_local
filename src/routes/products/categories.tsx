import React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Layers, ArrowLeft, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoryTreeManager } from "@/modules/products/components/CategoryTreeManager";

export const Route = createFileRoute("/products/categories")({
  component: CategoriesPage,
});

function CategoriesPage() {
  const { t } = useTranslation();

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap border-b pb-4">
        <div className="flex items-center gap-3">
          <Link to="/products">
            <Button variant="ghost" size="sm" className="h-9 w-9 p-0">
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              {t("products.categoriesPage.title")}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("products.categoriesPage.subtitle")}
            </p>
          </div>
        </div>

        <Link to="/products">
          <Button variant="outline" size="sm" className="gap-2">
            <Package className="h-4 w-4" />
            {t("products.categoriesPage.back")}
          </Button>
        </Link>
      </div>

      <CategoryTreeManager />
    </div>
  );
}
