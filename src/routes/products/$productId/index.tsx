import React, { useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  Package,
  Layers,
  Edit2,
  ArrowLeft,
  Thermometer,
  History,
  Barcode,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useProduct } from "@/modules/products/hooks/useProducts";
import { ProductLifecycleBadge } from "@/modules/products/components/ProductLifecycleBadge";
import { ProductApprovalActions } from "@/modules/products/components/ProductApprovalActions";
import { ProductApprovalHistoryDrawer } from "@/modules/products/components/ProductApprovalHistoryDrawer";
import { SkuHistoryModal } from "@/modules/products/components/SkuHistoryModal";
import { MultiBarcodeManager } from "@/modules/products/components/MultiBarcodeManager";
import { UnitConversionTable } from "@/modules/products/components/UnitConversionTable";
import { StorageComplianceCard } from "@/modules/products/components/StorageComplianceCard";
import { ProductImageSlider } from "@/modules/products/components/ProductImageSlider";
import { formatLocaleDate } from "@/lib/i18n/format";

export const Route = createFileRoute("/products/$productId/")({
  component: ProductDetailPage,
});

function ProductDetailPage() {
  const { t, i18n } = useTranslation();
  const { productId } = useParams({ from: "/products/$productId/" });
  const { data: product, isLoading, error, refetch } = useProduct(productId);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isSkuModalOpen, setIsSkuModalOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="p-12 text-center text-muted-foreground">
        {t("products.detailPage.loading")}
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="p-12 text-center space-y-4">
        <Package className="h-12 w-12 text-destructive mx-auto opacity-50" />
        <h2 className="text-lg font-bold">
          {t("products.detailPage.notFoundTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("products.detailPage.notFoundDesc")}
        </p>
        <Button asChild variant="outline">
          <Link to="/products">{t("products.detailPage.back")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap border-b pb-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm" className="h-9 w-9 p-0">
            <Link to="/products" aria-label={t("products.detailPage.back")}>
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </Button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold tracking-tight">
                {product.name}
              </h1>
              <ProductLifecycleBadge status={product.status} />
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground">
                {product.productCode}
              </span>
            </div>
            {product.nameAr && (
              <p className="text-xs text-muted-foreground font-arabic mt-0.5">
                {product.nameAr}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {product.hasVariants && (
            <Link
              to="/products/$productId/variants"
              params={{ productId: product.id }}
            >
              <Button variant="outline" size="sm" className="gap-2">
                <Layers className="h-4 w-4" />
                {t("products.detailPage.manageMatrix", {
                  count: product.variantCount,
                })}
              </Button>
            </Link>
          )}
          <Link
            to="/products/$productId/edit"
            params={{ productId: product.id }}
          >
            <Button size="sm" className="gap-2">
              <Edit2 className="h-4 w-4" />
              {t("products.detailPage.editMaster")}
            </Button>
          </Link>
        </div>
      </div>

      {/* Lifecycle Governance Action Bar */}
      <div className="rounded-xl border bg-card/60 p-4 shadow-xs flex items-center justify-between gap-4 flex-wrap">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t("products.detailPage.lifecycleGovState")}
          </span>
          <div className="text-sm font-medium mt-0.5">
            {t("products.detailPage.currentStatus")}{" "}
            <span className="font-bold">
              {t(`products.statusCodes.${product.status}`, {
                defaultValue: product.status.replace("_", " "),
              })}
            </span>
          </div>
        </div>

        <ProductApprovalActions
          product={product}
          onStatusChanged={() => refetch()}
          onOpenHistory={() => setIsHistoryOpen(true)}
        />
      </div>

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground flex items-center gap-2">
                <Package className="h-4 w-4 text-primary" />
                {t("products.detailPage.masterSpecs")}
              </h2>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsSkuModalOpen(true)}
                className="flex items-center gap-1.5"
              >
                <History className="h-3.5 w-3.5" />
                {t("products.detailPage.skuHistoryBtn")}
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <span className="text-xs text-muted-foreground block">
                  {t("products.detailPage.primarySku")}
                </span>
                <span className="font-mono font-medium">
                  {product.primarySku}
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">
                  {t("products.detailPage.category")}
                </span>
                <span className="font-medium">{product.categoryName}</span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">
                  {t("products.detailPage.brand")}
                </span>
                <span className="font-medium">
                  {product.brandName || t("products.detailPage.noBrand")}
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">
                  {t("products.detailPage.productType")}
                </span>
                <span className="font-medium">
                  {t(`products.productTypes.${product.productType}`, {
                    defaultValue: product.productType,
                  })}
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">
                  {t("products.detailPage.baseUom")}
                </span>
                <span className="font-medium">
                  {product.baseUomName} ({product.baseUomCode})
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">
                  {t("products.detailPage.defaultTaxRate")}
                </span>
                <span className="font-medium">
                  {product.defaultTaxRate ||
                    t("products.detailPage.noDefaultTax")}
                </span>
              </div>
            </div>

            {product.description && (
              <div className="pt-2 border-t">
                <span className="text-xs text-muted-foreground block mb-1">
                  {t("products.detailPage.description")}
                </span>
                <p className="text-sm text-foreground/90 whitespace-pre-wrap">
                  {product.description}
                </p>
              </div>
            )}
          </Card>

          {/* Barcode Manager */}
          <MultiBarcodeManager productId={product.id} />

          {/* Unit Conversion Table */}
          <UnitConversionTable
            productId={product.id}
            baseUomId={product.baseUomId}
            baseUomName={product.baseUomName}
          />

          {/* Traceability & Storage Card */}
          <StorageComplianceCard product={product} />
        </div>

        {/* Sidebar: Photo & Meta info (shown first on mobile for swipeable gallery) */}
        <div className="space-y-6 order-first md:order-last">
          <Card className="p-4 sm:p-5 space-y-4">
            <ProductImageSlider
              productId={product.id}
              productName={product.name}
              productStatus={product.status}
              images={product.images || []}
              legacyImageUrl={product.imageUrl}
              onChanged={() => refetch()}
            />
            <div className="text-xs text-muted-foreground text-start space-y-1 pt-2 border-t">
              <div>
                {t("products.detailPage.created")}{" "}
                {formatLocaleDate(product.createdAt, i18n.language)}
              </div>
              <div>
                {t("products.detailPage.lastUpdated")}{" "}
                {formatLocaleDate(product.updatedAt, i18n.language)}
              </div>
              {product.createdByName && (
                <div>
                  {t("products.detailPage.author")} {product.createdByName}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* SKU Audit History Modal */}
      <SkuHistoryModal
        productId={product.id}
        currentSku={product.primarySku}
        open={isSkuModalOpen}
        onOpenChange={setIsSkuModalOpen}
      />

      {/* Governance Audit History Drawer */}
      <ProductApprovalHistoryDrawer
        productId={product.id}
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
      />
    </div>
  );
}
