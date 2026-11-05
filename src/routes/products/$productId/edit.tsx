import React from "react";
import { createFileRoute, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ProductMasterForm } from "@/modules/products/components/ProductMasterForm";
import { useProduct } from "@/modules/products/hooks/useProducts";

export const Route = createFileRoute("/products/$productId/edit")({
  component: EditProductPage,
});

function EditProductPage() {
  const { t } = useTranslation();
  const { productId } = useParams({ from: "/products/$productId/edit" });
  const { data: product, isLoading, error } = useProduct(productId);

  if (isLoading) {
    return (
      <div className="p-12 text-center text-muted-foreground">
        {t("products.editPage.loading")}
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="p-12 text-center text-destructive">
        {t("products.editPage.loadError")}
      </div>
    );
  }

  return (
    <div className="p-6">
      <ProductMasterForm initialData={product} isEdit={true} />
    </div>
  );
}
