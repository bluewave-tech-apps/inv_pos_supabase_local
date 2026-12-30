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
          <Button asChild variant="ghost" size="sm" className="h-9 w-9 p-0">
            <Link to="/products" aria-label={t("products.categoriesPage.back")}>
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </Button>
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

        <Button asChild variant="outline" size="sm" className="gap-2">
          <Link to="/products">
            <Package className="h-4 w-4" aria-hidden="true" />
            {t("products.categoriesPage.back")}
          </Link>
        </Button>
      </div>

      <CategoryTreeManager />
    </div>
  );
}
