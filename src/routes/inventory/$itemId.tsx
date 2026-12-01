/**
 * Comprehensive 9-Tab Inventory Item Detail & Multi-Warehouse Governance Route
 * Feature: 006-inventory-items-tracking (T020, T027, T034, T041, T063, T070)
 */

import React, { useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Package,
  Layers,
  ArrowLeft,
  Building2,
  TrendingDown,
  Thermometer,
  QrCode,
  Barcode,
  FileText,
  History,
  Archive,
  Check,
  Copy,
  Info,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import AirtableBadge from "@/components/design-system/AirtableBadge";
import {
  useInventoryItemQuery,
  useArchiveInventoryItemMutation,
  useUpdateInventoryItemMutation,
} from "@/modules/inventory/queries/useInventoryItems";
import { WarehouseAssignmentMatrix } from "@/modules/inventory/components/WarehouseAssignmentMatrix";
import { ReorderPolicyEditor } from "@/modules/inventory/components/ReorderPolicyEditor";
import { StorageConstraintModal } from "@/modules/inventory/components/StorageConstraintModal";
import { TrackingPolicySettings } from "@/modules/inventory/components/TrackingPolicySettings";
import { BatchRegistryTable } from "@/modules/inventory/components/BatchRegistryTable";
import { SerialRegistryTable } from "@/modules/inventory/components/SerialRegistryTable";
import { ComplianceDocumentList } from "@/modules/inventory/components/ComplianceDocumentList";
import { InventoryAuditHistoryTable } from "@/modules/inventory/components/InventoryAuditHistoryTable";
import type { InventoryItemStatus } from "@/modules/inventory/schemas/inventory-item.schema";

export const Route = createFileRoute("/inventory/$itemId")({
  component: InventoryItemDetailPage,
});

type ActiveTab =
  | "general"
  | "warehouses"
  | "reorder"
  | "storage"
  | "tracking"
  | "batches"
  | "serials"
  | "documents"
  | "audit";

function InventoryItemDetailPage() {
  const { t } = useTranslation();
  const { itemId } = useParams({ from: "/inventory/$itemId" });
  const { data: item, isLoading, error } = useInventoryItemQuery(itemId);
  const [activeTab, setActiveTab] = useState<ActiveTab>("general");
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [descriptionValue, setDescriptionValue] = useState("");
  const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);
  const [archiveReason, setArchiveReason] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);

  const archiveMutation = useArchiveInventoryItemMutation();
  const updateMutation = useUpdateInventoryItemMutation();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="p-8 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span>{t("inventory.loadingItem", { id: itemId })}</span>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error || !item) {
    return (
      <Card className="max-w-lg mx-auto mt-8">
        <CardContent className="p-10 text-center space-y-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive mx-auto">
            <Package className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">
              {t("inventory.notFoundTitle")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t("inventory.notFoundDesc")}
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/inventory">
              <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
              {t("inventory.backToCatalog")}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(item.inventoryCode);
      setCopiedCode(true);
      toast.success(`Copied ${item.inventoryCode}`);
      setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConfirmArchive = async () => {
    try {
      await archiveMutation.mutateAsync({
        id: item.id,
        changeReason: archiveReason.trim() || "Manual archive request",
      });
      toast.success(`Archived inventory item ${item.inventoryCode}`);
      setIsArchiveDialogOpen(false);
      setArchiveReason("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("inventory.archiveAlert"),
      );
    }
  };

  const handleSaveDescription = async () => {
    try {
      await updateMutation.mutateAsync({
        id: item.id,
        description: descriptionValue,
        changeReason: "Updated item description",
      });
      setIsEditingDescription(false);
      toast.success("Operational notes updated.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("inventory.updateDescError"),
      );
    }
  };

  const getStatusBadge = (status: InventoryItemStatus) => {
    switch (status) {
      case "ACTIVE":
        return <Badge variant="success">ACTIVE</Badge>;
      case "INACTIVE":
        return <Badge variant="secondary">INACTIVE</Badge>;
      case "ARCHIVED":
        return <Badge variant="destructive">ARCHIVED</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const enabledTrackingFlags = [
    item.trackingPolicy?.isBatchTracked && "Batch",
    item.trackingPolicy?.isSerialTracked && "Serial",
    item.trackingPolicy?.isExpiryTracked && "Expiry",
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-5">
      {/* Header & Breadcrumb Card */}
      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Link
                  to="/inventory"
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {t("inventory.backToDirectory")}
                </Link>
                <span className="text-muted-foreground/50">&bull;</span>
                <span className="font-mono text-muted-foreground">
                  ID: {item.id}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground font-mono">
                  {item.inventoryCode}
                </h1>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  onClick={handleCopyCode}
                  title="Copy inventory code"
                >
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
                <span className="text-sm sm:text-base text-foreground/90 font-medium truncate">
                  {item.variantName}
                </span>
                <AirtableBadge variant="blue" dot={false}>
                  SKU: {item.sku}
                </AirtableBadge>
                {getStatusBadge(item.status)}
              </div>

              <p className="text-xs text-muted-foreground">
                Bound 1:1 to Catalog Product &bull; Stock UOM:{" "}
                <strong className="text-foreground">{item.stockUomCode}</strong>{" "}
                ({item.stockUomName})
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {item.status !== "ARCHIVED" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setArchiveReason("");
                    setIsArchiveDialogOpen(true);
                  }}
                  disabled={archiveMutation.isPending}
                  className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive text-xs h-8 w-full sm:w-auto"
                >
                  <Archive className="h-3.5 w-3.5 mr-1.5" />
                  {t("inventory.archiveItem")}
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick Governance KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground">
              {t("inventory.details.stockUom")}
            </span>
            <div className="text-sm font-bold font-mono text-foreground">
              {item.stockUomCode}
            </div>
            <p className="text-[11px] text-muted-foreground truncate">
              {item.stockUomName}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground">
              Traceability Controls
            </span>
            <div className="text-sm font-bold text-foreground">
              {enabledTrackingFlags.length > 0
                ? enabledTrackingFlags.join(" • ")
                : "Standard"}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {enabledTrackingFlags.length} active tracking rules
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground">
              {t("inventory.details.issueStrategy")}
            </span>
            <div className="text-sm font-bold font-mono text-primary">
              {item.trackingPolicy?.issueStrategy ?? "FIFO"}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Stock pick governance
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] uppercase tracking-wider font-medium text-muted-foreground">
              {t("inventory.details.status")}
            </span>
            <div className="pt-0.5">{getStatusBadge(item.status)}</div>
            <p className="text-[11px] text-muted-foreground">
              Updated {new Date(item.updatedAt).toLocaleDateString()}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Decoupling Governance Alert Note */}
      <Alert className="border-sky-500/30 bg-sky-500/5 text-sky-700 dark:text-sky-300 [&>svg]:text-sky-600 dark:[&>svg]:text-sky-400">
        <Info className="h-4 w-4" />
        <AlertDescription>
          {t("inventory.architecturalConstraint")}
        </AlertDescription>
      </Alert>

      {/* 9-Tab shadcn Navigation */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as ActiveTab)}
        className="space-y-4"
      >
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex h-auto w-max min-w-full justify-start gap-1 p-1">
            <TabsTrigger
              value="general"
              className="gap-1.5 text-xs px-3 py-1.5"
            >
              <Package className="h-3.5 w-3.5" />
              {t("inventory.tabs.general")}
            </TabsTrigger>
            <TabsTrigger
              value="warehouses"
              className="gap-1.5 text-xs px-3 py-1.5"
            >
              <Building2 className="h-3.5 w-3.5" />
              {t("inventory.tabs.warehouses")}
            </TabsTrigger>
            <TabsTrigger
              value="reorder"
              className="gap-1.5 text-xs px-3 py-1.5"
            >
              <TrendingDown className="h-3.5 w-3.5" />
              {t("inventory.tabs.reorder")}
            </TabsTrigger>
            <TabsTrigger
              value="storage"
              className="gap-1.5 text-xs px-3 py-1.5"
            >
              <Thermometer className="h-3.5 w-3.5" />
              {t("inventory.tabs.storage")}
            </TabsTrigger>
            <TabsTrigger
              value="tracking"
              className="gap-1.5 text-xs px-3 py-1.5"
            >
              <QrCode className="h-3.5 w-3.5" />
              {t("inventory.tabs.tracking")}
            </TabsTrigger>
            <TabsTrigger
              value="batches"
              className="gap-1.5 text-xs px-3 py-1.5"
            >
              <Layers className="h-3.5 w-3.5" />
              {t("inventory.tabs.batches")}
            </TabsTrigger>
            <TabsTrigger
              value="serials"
              className="gap-1.5 text-xs px-3 py-1.5"
            >
              <Barcode className="h-3.5 w-3.5" />
              {t("inventory.tabs.serials")}
            </TabsTrigger>
            <TabsTrigger
              value="documents"
              className="gap-1.5 text-xs px-3 py-1.5"
            >
              <FileText className="h-3.5 w-3.5" />
              {t("inventory.tabs.documents")}
            </TabsTrigger>
            <TabsTrigger value="audit" className="gap-1.5 text-xs px-3 py-1.5">
              <History className="h-3.5 w-3.5" />
              {t("inventory.tabs.audit")}
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: General Info */}
        <TabsContent value="general" className="mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card className="lg:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  {t("inventory.details.masterDetails")}
                </CardTitle>
                <CardDescription>
                  Core master identity and operational remarks for this
                  inventory item.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-md border border-border bg-muted/20 p-3">
                    <span className="text-muted-foreground block mb-1">
                      {t("inventory.details.code")}
                    </span>
                    <span className="font-mono text-foreground font-semibold">
                      {item.inventoryCode}
                    </span>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-3">
                    <span className="text-muted-foreground block mb-1">
                      {t("inventory.details.variant")}
                    </span>
                    <span className="text-foreground font-semibold">
                      {item.variantName}
                    </span>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-3">
                    <span className="text-muted-foreground block mb-1">
                      {t("inventory.details.stockUom")}
                    </span>
                    <span className="text-foreground font-medium">
                      {item.stockUomName} ({item.stockUomCode})
                    </span>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-3">
                    <span className="text-muted-foreground block mb-1">
                      {t("inventory.details.status")}
                    </span>
                    {getStatusBadge(item.status)}
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-3">
                    <span className="text-muted-foreground block mb-1">
                      {t("inventory.details.createdAt")}
                    </span>
                    <span className="text-foreground">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-3">
                    <span className="text-muted-foreground block mb-1">
                      {t("inventory.details.updatedAt")}
                    </span>
                    <span className="text-foreground">
                      {new Date(item.updatedAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                <Separator />

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs font-semibold text-foreground">
                      {t("inventory.details.notes")}
                    </Label>
                    {!isEditingDescription ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-primary"
                        onClick={() => {
                          setDescriptionValue(item.description ?? "");
                          setIsEditingDescription(true);
                        }}
                      >
                        {t("inventory.details.editNotes")}
                      </Button>
                    ) : (
                      <div className="flex gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => setIsEditingDescription(false)}
                          disabled={updateMutation.isPending}
                        >
                          {t("inventory.details.cancel")}
                        </Button>
                        <Button
                          size="sm"
                          className="h-7 text-xs"
                          onClick={handleSaveDescription}
                          disabled={updateMutation.isPending}
                        >
                          {updateMutation.isPending && (
                            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                          )}
                          {t("inventory.details.save")}
                        </Button>
                      </div>
                    )}
                  </div>

                  {isEditingDescription ? (
                    <Textarea
                      rows={3}
                      value={descriptionValue}
                      onChange={(e) => setDescriptionValue(e.target.value)}
                      placeholder="Add internal operational notes or handling instructions..."
                    />
                  ) : (
                    <div className="rounded-md border border-border bg-muted/15 p-3 text-xs text-muted-foreground min-h-[60px]">
                      {item.description || t("inventory.details.noNotes")}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Quick Status / Tracking Snapshot */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  {t("inventory.details.traceabilityTitle")}
                </CardTitle>
                <CardDescription>
                  Active lot, serial, and expiration rules.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between py-1">
                    <span className="text-muted-foreground">
                      {t("inventory.details.batchTracking")}
                    </span>
                    {item.trackingPolicy?.isBatchTracked ? (
                      <Badge variant="success">
                        {t("inventory.details.enabled")}
                      </Badge>
                    ) : (
                      <Badge variant="outline">
                        {t("inventory.details.disabled")}
                      </Badge>
                    )}
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between py-1">
                    <span className="text-muted-foreground">
                      {t("inventory.details.serialTracking")}
                    </span>
                    {item.trackingPolicy?.isSerialTracked ? (
                      <Badge variant="success">
                        {t("inventory.details.enabled")}
                      </Badge>
                    ) : (
                      <Badge variant="outline">
                        {t("inventory.details.disabled")}
                      </Badge>
                    )}
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between py-1">
                    <span className="text-muted-foreground">
                      {t("inventory.details.expiryTracking")}
                    </span>
                    {item.trackingPolicy?.isExpiryTracked ? (
                      <Badge variant="success">
                        {t("inventory.details.enabled")}
                      </Badge>
                    ) : (
                      <Badge variant="outline">
                        {t("inventory.details.disabled")}
                      </Badge>
                    )}
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between py-1">
                    <span className="text-muted-foreground">
                      {t("inventory.details.issueStrategy")}
                    </span>
                    <Badge variant="secondary" className="font-mono">
                      {item.trackingPolicy?.issueStrategy ?? "FIFO"}
                    </Badge>
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-xs"
                  onClick={() => setActiveTab("tracking")}
                >
                  {t("inventory.details.configurePolicy")}
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 2: Warehouses */}
        <TabsContent value="warehouses" className="mt-0">
          <WarehouseAssignmentMatrix inventoryItemId={item.id} />
        </TabsContent>

        {/* Tab 3: Reorder Policies */}
        <TabsContent value="reorder" className="mt-0">
          <ReorderPolicyEditor inventoryItemId={item.id} />
        </TabsContent>

        {/* Tab 4: Storage Constraints */}
        <TabsContent value="storage" className="mt-0">
          <StorageConstraintModal inventoryItemId={item.id} />
        </TabsContent>

        {/* Tab 5: Tracking Policy Settings */}
        <TabsContent value="tracking" className="mt-0">
          <TrackingPolicySettings
            inventoryItemId={item.id}
            initialPolicy={item.trackingPolicy}
          />
        </TabsContent>

        {/* Tab 6: Batches & Lots */}
        <TabsContent value="batches" className="mt-0">
          <BatchRegistryTable inventoryItemId={item.id} />
        </TabsContent>

        {/* Tab 7: Serial Numbers */}
        <TabsContent value="serials" className="mt-0">
          <SerialRegistryTable inventoryItemId={item.id} />
        </TabsContent>

        {/* Tab 8: Compliance Documents */}
        <TabsContent value="documents" className="mt-0">
          <ComplianceDocumentList inventoryItemId={item.id} />
        </TabsContent>

        {/* Tab 9: Audit Trail */}
        <TabsContent value="audit" className="mt-0">
          <InventoryAuditHistoryTable
            entityType="InventoryItem"
            entityId={item.id}
          />
        </TabsContent>
      </Tabs>

      {/* Archive Item AlertDialog */}
      <AlertDialog
        open={isArchiveDialogOpen}
        onOpenChange={(open) =>
          !open && !archiveMutation.isPending && setIsArchiveDialogOpen(false)
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="w-4 h-4" />
              Archive Inventory Item?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Archiving{" "}
              <span className="font-mono font-semibold text-foreground">
                {item.inventoryCode}
              </span>{" "}
              ({item.variantName}) disables new transactions and stock
              allocations for this item.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5 py-1">
            <Label htmlFor="archive-reason" className="text-xs font-medium">
              Archive Reason (Optional)
            </Label>
            <Textarea
              id="archive-reason"
              rows={2}
              placeholder="e.g. Discontinued SKU or replaced by newer model"
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              disabled={archiveMutation.isPending}
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={archiveMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmArchive();
              }}
              disabled={archiveMutation.isPending}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              {archiveMutation.isPending && (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              )}
              Archive Item
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
