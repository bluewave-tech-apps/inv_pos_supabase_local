import React, { useState } from "react";
import { createFileRoute, useParams, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Sparkles,
  Layers,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Barcode,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProduct } from "@/modules/products/hooks/useProducts";
import { useProductVariants } from "@/modules/products/hooks/useProductVariants";
import { AttributeManagerDialog } from "@/modules/products/components/AttributeManagerDialog";
import { VariantMatrixGenerator } from "@/modules/products/components/VariantMatrixGenerator";
import { VariantDetailDrawer } from "@/modules/products/components/VariantDetailDrawer";
import { ProductLifecycleBadge } from "@/modules/products/components/ProductLifecycleBadge";
import type { ProductVariantDto } from "@/modules/products/types/products.types";

export const Route = createFileRoute("/products/$productId/variants")({
  component: ProductVariantsPage,
});

function ProductVariantsPage() {
  const { t } = useTranslation();
  const { productId } = useParams({ from: "/products/$productId/variants" });
  const {
    data: product,
    isLoading: isProductLoading,
    error: productError,
  } = useProduct(productId);
  const {
    data: variants = [],
    isLoading: isVariantsLoading,
    refetch,
  } = useProductVariants(productId);

  const [search, setSearch] = useState("");
  const [isAttributeCatalogOpen, setIsAttributeCatalogOpen] = useState(false);
  const [isMatrixGeneratorOpen, setIsMatrixGeneratorOpen] = useState(false);
  const [selectedVariant, setSelectedVariant] =
    useState<ProductVariantDto | null>(null);

  if (isProductLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <p className="text-sm text-muted-foreground">
          {t("products.variantsPage.loading")}
        </p>
      </div>
    );
  }

  if (productError || !product) {
    return (
      <div className="p-8 text-center">
        <p className="text-destructive font-semibold">
          {t("products.variantsPage.loadError")}
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/products">
            {t("products.variantsPage.returnToCatalog")}
          </Link>
        </Button>
      </div>
    );
  }

  const filteredVariants = variants.filter(
    (v) =>
      v.variantName.toLowerCase().includes(search.toLowerCase()) ||
      v.variantCode.toLowerCase().includes(search.toLowerCase()) ||
      v.sku.toLowerCase().includes(search.toLowerCase()),
  );

  const activeCount = variants.filter((v) => v.isActive).length;

  return (
    <div className="space-y-6 p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-6">
        <div className="flex items-center gap-4">
          <Button asChild variant="ghost" size="icon">
            <Link to="/products/$productId" params={{ productId }}>
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </Button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight">
                {product.name} — {t("products.variantsPage.variantsTitle")}
              </h1>
              <ProductLifecycleBadge status={product.status} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t("products.variantsPage.code")}{" "}
              <span className="font-mono">{product.productCode}</span> |{" "}
              {t("products.variantsPage.primarySkuLabel")}{" "}
              <span className="font-mono">{product.primarySku}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setIsAttributeCatalogOpen(true)}
            className="flex items-center gap-1.5"
          >
            <Layers className="h-4 w-4" />
            {t("products.variantsPage.attributeCatalog")}
          </Button>

          {product.hasVariants && (
            <Button
              onClick={() => setIsMatrixGeneratorOpen(true)}
              className="flex items-center gap-1.5"
            >
              <Sparkles className="h-4 w-4" />
              {t("products.variantsPage.generateMatrix")}
            </Button>
          )}
        </div>
      </div>

      {/* Warning if variants disabled */}
      {!product.hasVariants && (
        <div className="flex items-center gap-3 rounded-lg border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-400">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">
              {t("products.variantsPage.disabledWarningTitle")}
            </p>
            <p className="text-xs mt-0.5 opacity-90">
              {t("products.variantsPage.disabledWarningDesc")}
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/products/$productId/edit" params={{ productId }}>
              {t("products.detailPage.editMaster")}
            </Link>
          </Button>
        </div>
      )}

      {/* Main Variants Content */}
      {product.hasVariants && (
        <div className="space-y-4">
          {/* Controls & Metrics */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative max-w-sm flex-1">
              <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("products.variantsPage.searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ps-9 text-sm"
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="rounded bg-muted px-2 py-1 font-medium">
                {t("products.variantsPage.totalVariants", {
                  count: variants.length,
                })}
              </span>
              <span className="rounded bg-emerald-500/10 text-emerald-600 px-2 py-1 font-medium">
                {t("products.variantsPage.activeVariants", {
                  count: activeCount,
                })}
              </span>
            </div>
          </div>

          {/* Variants Table */}
          {isVariantsLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {t("products.variantsPage.loadingVariants")}
            </div>
          ) : filteredVariants.length === 0 ? (
            <div className="rounded-lg border border-dashed p-12 text-center">
              <Layers className="mx-auto h-10 w-10 text-muted-foreground/50" />
              <h3 className="mt-4 text-base font-semibold">
                {t("products.variantsPage.noVariantsTitle")}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
                {t("products.variantsPage.noVariantsDesc")}
              </p>
              <Button
                onClick={() => setIsMatrixGeneratorOpen(true)}
                size="sm"
                className="mt-4"
              >
                <Sparkles className="me-1.5 h-4 w-4" />
                {t("products.variantsPage.generateMatrixBtn")}
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full text-start text-xs">
                <thead className="border-b bg-muted/50 font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">
                      {t("products.variantsPage.colVariantName")}
                    </th>
                    <th className="px-4 py-3">
                      {t("products.variantsPage.colCodeSku")}
                    </th>
                    <th className="px-4 py-3">
                      {t("products.variantsPage.colAttributes")}
                    </th>
                    <th className="px-4 py-3">
                      {t("products.variantsPage.colStatus")}
                    </th>
                    <th className="px-4 py-3 text-end">
                      {t("products.variantsPage.colActions")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredVariants.map((v) => (
                    <tr
                      key={v.id}
                      className="hover:bg-muted/30 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground text-sm">
                          {v.variantName}
                        </div>
                        {v.variantNameAr && (
                          <div
                            className="text-xs text-muted-foreground"
                            dir="rtl"
                          >
                            {v.variantNameAr}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs">{v.variantCode}</div>
                        <div className="font-mono text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Barcode className="h-3 w-3" /> {v.sku}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {v.attributeValues.map((av) => (
                            <span
                              key={av.attributeValueId}
                              className="inline-flex items-center gap-1 rounded border bg-background px-2 py-0.5 text-xs font-medium"
                            >
                              {av.colorHex && (
                                <span
                                  className="h-2.5 w-2.5 rounded-full border border-black/10"
                                  style={{ backgroundColor: av.colorHex }}
                                />
                              )}
                              <span>{av.value}</span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                            v.isActive
                              ? "bg-emerald-500/10 text-emerald-600"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {v.isActive ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> {t("products.common.active")}
                            </>
                          ) : (
                            <>
                              <XCircle className="h-3 w-3" /> {t("products.common.inactive")}
                            </>
                          )}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedVariant(v)}
                          className="flex items-center gap-1"
                        >
                          <Eye className="h-3.5 w-3.5" />{" "}
                          {t("products.variantsPage.details")}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Attribute Catalog Dialog */}
      <AttributeManagerDialog
        open={isAttributeCatalogOpen}
        onOpenChange={setIsAttributeCatalogOpen}
      />

      {/* Matrix Generator Dialog */}
      {product.hasVariants && (
        <VariantMatrixGenerator
          productId={product.id}
          productCode={product.productCode}
          productName={product.name}
          primarySku={product.primarySku}
          open={isMatrixGeneratorOpen}
          onOpenChange={setIsMatrixGeneratorOpen}
          onVariantsCreated={() => refetch()}
        />
      )}

      {/* Variant Details Drawer */}
      <VariantDetailDrawer
        variant={selectedVariant}
        open={Boolean(selectedVariant)}
        onOpenChange={(open) => {
          if (!open) setSelectedVariant(null);
        }}
      />
    </div>
  );
}
