/**
 * Fleetbase Integration & Fleet Hub Route View
 * Displays connected user account, internal places, order configs, and live orders
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/fleetbase
 */

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FulfillmentErrorBoundary } from "@/modules/fulfillment/components/FulfillmentErrorBoundary";
import { translateFulfillmentEnum } from "@/modules/fulfillment/utils/fulfillment-i18n";
import { useQuery } from "@tanstack/react-query";
import {
  getFleetbaseAccountInfoFn,
  getFleetbaseOrderConfigsFn,
  getFleetbasePlacesFn,
  getFleetbaseOrdersFn,
} from "@/modules/fulfillment/api/fleetbase-integration.server";
import {
  getFleetbaseConsoleUrl,
  buildFleetbaseTrackingUrl,
} from "@/modules/fulfillment/utils/fleetbase-urls";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Truck,
  Building2,
  Workflow,
  MapPin,
  CheckCircle2,
  ExternalLink,
  Search,
  User,
  Phone,
  Mail,
  Globe,
  Clock,
  ShieldCheck,
  RefreshCw,
  Navigation,
  Key,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/fulfillment/fleetbase")({
  component: FleetbaseHubPage,
  errorComponent: FulfillmentErrorBoundary,
});

function FleetbaseHubPage() {
  const { t } = useTranslation("fulfillment");
  const [placeSearch, setPlaceSearch] = useState("");
  const [activeTab, setActiveTab] = useState("order-configs");
  const fleetbaseConsoleUrl = getFleetbaseConsoleUrl(
    import.meta.env.VITE_FLEETBASE_CONSOLE_URL
  );

  // 1. Fetch connected Account Info & User Profile
  const {
    data: accountInfo,
    isLoading: isLoadingAccount,
    refetch: refetchAccount,
    isRefetching: isRefetchingAccount,
  } = useQuery({
    queryKey: ["fleetbase-account-info"],
    queryFn: () => getFleetbaseAccountInfoFn(),
  });

  // 2. Fetch Order Configurations
  const {
    data: orderConfigs = [],
    isLoading: isLoadingConfigs,
    refetch: refetchConfigs,
    isRefetching: isRefetchingConfigs,
  } = useQuery({
    queryKey: ["fleetbase-order-configs"],
    queryFn: () => getFleetbaseOrderConfigsFn(),
  });

  // 3. Fetch Internal Places / Addresses
  const {
    data: places = [],
    isLoading: isLoadingPlaces,
    refetch: refetchPlaces,
    isRefetching: isRefetchingPlaces,
  } = useQuery({
    queryKey: ["fleetbase-places"],
    queryFn: () => getFleetbasePlacesFn(),
  });

  // 4. Fetch Live Orders
  const {
    data: orders = [],
    isLoading: isLoadingOrders,
    refetch: refetchOrders,
    isRefetching: isRefetchingOrders,
  } = useQuery({
    queryKey: ["fleetbase-orders"],
    queryFn: () => getFleetbaseOrdersFn(),
    refetchInterval: 20000,
  });

  const handleRefreshAll = async () => {
    toast.info(t("pages.fleetbase.toasts.refreshing"));
    await Promise.all([
      refetchAccount(),
      refetchConfigs(),
      refetchPlaces(),
      refetchOrders(),
    ]);
    toast.success(t("pages.fleetbase.toasts.refreshed"));
  };

  const filteredPlaces = places.filter(
    (p) =>
      !placeSearch ||
      (p.name && p.name.toLowerCase().includes(placeSearch.toLowerCase())) ||
      (p.address &&
        p.address.toLowerCase().includes(placeSearch.toLowerCase())) ||
      (p.city && p.city.toLowerCase().includes(placeSearch.toLowerCase())),
  );

  return (
    <div className="p-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-sm">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                {t("pages.fleetbase.title")}
              </h1>
              <Badge className="bg-emerald-600 text-white text-[11px] gap-1 px-2 py-0.5">
                <CheckCircle2 className="w-3 h-3" /> {t("pages.fleetbase.liveBridgeBadge")}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {t("pages.fleetbase.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefreshAll}
            disabled={
              isRefetchingAccount ||
              isRefetchingConfigs ||
              isRefetchingPlaces ||
              isRefetchingOrders
            }
            className="text-xs gap-1.5 h-9"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                isRefetchingAccount ? "animate-spin" : ""
              }`}
            />
            {t("pages.fleetbase.syncBtn")}
          </Button>

          <Button
            asChild
            size="sm"
            className="text-xs gap-1.5 h-9 bg-card hover:bg-secondary/80 text-foreground"
          >
            <a
              href={`${fleetbaseConsoleUrl}/customer-portal/auth/login`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {t("pages.fleetbase.openPortalBtn")}
            </a>
          </Button>
        </div>
      </div>

      {/* Account & Connection Overview Card */}
      <Card className="shadow-sm border-blue-100 bg-gradient-to-r from-blue-50/40 via-white to-slate-50/40">
        <CardHeader className="pb-3 border-b">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <CardTitle className="text-sm font-semibold">
                {t("pages.fleetbase.accountCardTitle")}
              </CardTitle>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className="font-mono text-[10px] bg-white"
                dir="ltr"
              >
                {t("pages.fleetbase.hostBadge", {
                  host: accountInfo?.host || "http://localhost:8000",
                })}
              </Badge>
              <Badge
                variant="outline"
                className="font-mono text-[10px] bg-white flex items-center gap-1"
                dir="ltr"
              >
                <Key className="w-3 h-3 text-amber-500" />{" "}
                {t("pages.fleetbase.keyBadge", { key: "flb_live_...qkMJ" })}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          {isLoadingAccount ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              {t("pages.fleetbase.checkingCredentials")}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Organization */}
              <div className="flex items-center gap-3 p-3 bg-white rounded-lg border">
                <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground uppercase font-semibold">
                    {t("pages.fleetbase.orgLabel")}
                  </p>
                  <p className="text-sm font-bold text-foreground">
                    {accountInfo?.name || "Bluewave Shipping"}
                  </p>
                  <p className="text-[11px] text-muted-foreground font-mono" dir="ltr">
                    {t("pages.fleetbase.idLabel", { id: accountInfo?.id || "—" })}
                  </p>
                </div>
              </div>

              {/* Owner / Authenticated User */}
              <div className="flex items-center gap-3 p-3 bg-white rounded-lg border">
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground uppercase font-semibold">
                    {t("pages.fleetbase.accountOwnerLabel")}
                  </p>
                  <p className="text-sm font-bold text-foreground">
                    {accountInfo?.owner?.name || "Ahmed Medo"}
                  </p>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1" dir="ltr">
                    <Mail className="w-3 h-3" />
                    {accountInfo?.owner?.email || "ahmedmedodev@gmail.com"}
                  </p>
                </div>
              </div>

              {/* Phone & Region */}
              <div className="flex items-center gap-3 p-3 bg-white rounded-lg border">
                <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
                  <Phone className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground uppercase font-semibold">
                    {t("pages.fleetbase.contactRegionLabel")}
                  </p>
                  <p className="text-sm font-bold text-foreground" dir="ltr">
                    {accountInfo?.owner?.phone || "+201032724048"}
                  </p>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Globe className="w-3 h-3" />{" "}
                    {t("pages.fleetbase.countryEgypt", {
                      code: accountInfo?.owner?.country || "EG",
                    })}
                  </p>
                </div>
              </div>

              {/* Operational Timezone */}
              <div className="flex items-center gap-3 p-3 bg-white rounded-lg border">
                <div className="p-2 rounded-lg bg-purple-50 text-purple-600">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground uppercase font-semibold">
                    {t("pages.fleetbase.timezoneLabel")}
                  </p>
                  <p className="text-sm font-bold text-foreground" dir="ltr">
                    {accountInfo?.timezone || "Africa/Cairo"}
                  </p>
                  <p className="text-[11px] text-emerald-600 font-medium">
                    {t("pages.fleetbase.statusPrefix", {
                      status: translateFulfillmentEnum(
                        t,
                        "fleetbaseStatuses",
                        accountInfo?.owner?.status || "active"
                      ),
                    })}
                  </p>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabs: Order Types, Internal Places, Synced Orders */}
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-4"
      >
        <TabsList className="bg-muted/60 p-1">
          <TabsTrigger value="order-configs" className="gap-2 text-xs">
            <Workflow className="w-3.5 h-3.5" />
            {t("pages.fleetbase.tabs.orderConfigs", { count: orderConfigs.length })}
          </TabsTrigger>
          <TabsTrigger value="places" className="gap-2 text-xs">
            <MapPin className="w-3.5 h-3.5" />
            {t("pages.fleetbase.tabs.places", { count: places.length })}
          </TabsTrigger>
          <TabsTrigger value="orders" className="gap-2 text-xs">
            <Navigation className="w-3.5 h-3.5" />
            {t("pages.fleetbase.tabs.orders", { count: orders.length })}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Order Types (Order Configs) */}
        <TabsContent value="order-configs" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span>{t("pages.fleetbase.configs.title")}</span>
                <Badge variant="outline" className="text-xs font-mono" dir="ltr">
                  GET /v1/order-configs
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                {t("pages.fleetbase.configs.desc")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingConfigs ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  {t("pages.fleetbase.configs.loading")}
                </div>
              ) : orderConfigs.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
                  {t("pages.fleetbase.configs.empty")}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {orderConfigs.map((cfg) => (
                    <div
                      key={cfg.id}
                      className="p-4 rounded-xl border bg-card hover:border-blue-300 transition-all shadow-sm space-y-3"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm">
                              {cfg.name}
                            </span>
                            <Badge variant="secondary" className="text-[10px]">
                              {cfg.key}
                            </Badge>
                          </div>
                          <p className="text-[10px] font-mono text-muted-foreground" dir="ltr">
                            {cfg.namespace}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className="bg-blue-50 text-blue-700 text-[10px]"
                          dir="ltr"
                        >
                          v{cfg.version || "0.0.1"}
                        </Badge>
                      </div>

                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {cfg.description || t("pages.fleetbase.configs.noDescription")}
                      </p>

                      {/* Workflow Flow Steps */}
                      <div className="space-y-1.5 pt-2 border-t">
                        <span className="text-[11px] font-semibold text-muted-foreground block">
                          {t("pages.fleetbase.configs.lifecycleFlow", {
                            count: cfg.flow?.length || 0,
                          })}
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {cfg.flow?.map((step, idx) => (
                            <span
                              key={step.code}
                              className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                                step.complete
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-muted/50 text-foreground border-border"
                              }`}
                            >
                              {idx + 1}.{" "}
                              {translateFulfillmentEnum(
                                t,
                                "fleetbaseStatuses",
                                step.status
                              )}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Tags */}
                      {cfg.tags && cfg.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {cfg.tags.map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Internal Places / Addresses */}
        <TabsContent value="places" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <span>{t("pages.fleetbase.places.title")}</span>
                    <Badge variant="secondary" className="font-mono text-xs">
                      {places.length}
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {t("pages.fleetbase.places.desc")}
                  </CardDescription>
                </div>
                <div className="relative w-72">
                  <Search className="absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder={t("pages.fleetbase.places.searchPlaceholder")}
                    value={placeSearch}
                    onChange={(e) => setPlaceSearch(e.target.value)}
                    className="ps-8 h-8 text-xs"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {isLoadingPlaces ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  {t("pages.fleetbase.places.loading")}
                </div>
              ) : filteredPlaces.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
                  {t("pages.fleetbase.places.empty")}
                </div>
              ) : (
                <div className="rounded-lg border overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.places.columns.placeName")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.places.columns.address")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.places.columns.cityProvince")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.places.columns.country")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.places.columns.coordinates")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.places.columns.phone")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPlaces.map((place) => (
                        <TableRow key={place.id} className="hover:bg-muted/30">
                          <TableCell className="text-xs font-medium">
                            <div className="flex items-center gap-2">
                              <div className="p-1.5 rounded-md bg-blue-50 text-blue-600">
                                <MapPin className="w-3.5 h-3.5" />
                              </div>
                              <div>
                                <span className="font-bold text-foreground">
                                  {place.name || t("pages.fleetbase.places.unnamedPlace")}
                                </span>
                                <span className="block font-mono text-[10px] text-muted-foreground" dir="ltr">
                                  {place.id}
                                </span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                            {place.address || place.street1 || t("common.na")}
                          </TableCell>
                          <TableCell className="text-xs">
                            <span className="font-medium text-foreground">
                              {place.city || "Suez"}
                            </span>
                            {place.province && (
                              <span className="text-muted-foreground text-[11px] block">
                                {place.province}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs font-mono">
                            <Badge variant="outline" className="text-[10px]">
                              {place.country || "EG"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs font-mono text-muted-foreground" dir="ltr">
                            {place.location?.coordinates ? (
                              <span>
                                {place.location.coordinates[0].toFixed(4)},{" "}
                                {place.location.coordinates[1].toFixed(4)}
                              </span>
                            ) : (
                              <span className="italic">
                                {t("pages.fleetbase.places.notGeocoded")}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {place.phone ? (
                              <span className="font-mono" dir="ltr">{place.phone}</span>
                            ) : (
                              <span className="text-muted-foreground italic">
                                —
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Live Fleetbase Orders */}
        <TabsContent value="orders" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span>{t("pages.fleetbase.orders.title")}</span>
                <Badge variant="secondary" className="font-mono text-xs">
                  {orders.length}
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                {t("pages.fleetbase.orders.desc")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingOrders ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  {t("pages.fleetbase.orders.loading")}
                </div>
              ) : orders.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
                  {t("pages.fleetbase.orders.empty")}
                </div>
              ) : (
                <div className="rounded-lg border overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.orders.columns.orderId")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.orders.columns.workflowType")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.orders.columns.pickupHub")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.orders.columns.destination")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.orders.columns.status")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.orders.columns.assignedDriver")}
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          {t("pages.fleetbase.orders.columns.trackingCode")}
                        </TableHead>
                        <TableHead className="text-end text-xs font-semibold">
                          {t("pages.fleetbase.orders.columns.action")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orders.map((ord) => (
                        <TableRow key={ord.id} className="hover:bg-muted/30">
                          <TableCell className="text-xs font-mono font-medium">
                            <div>
                              <span className="font-bold text-foreground" dir="ltr">
                                {ord.id}
                              </span>
                              {ord.internal_id && (
                                <span className="block text-[10px] text-muted-foreground" dir="ltr">
                                  {t("pages.fleetbase.orders.refPrefix", {
                                    ref: ord.internal_id,
                                  })}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge variant="secondary" className="text-[10px]">
                              {ord.order_config || ord.type}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs font-medium text-foreground">
                            {ord.pickup_name}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                            {ord.dropoff_name}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge
                              className={`text-[10px] ${
                                ord.status === "completed"
                                  ? "bg-emerald-600 text-white"
                                  : ord.status === "dispatched" ||
                                      ord.status === "enroute"
                                    ? "bg-blue-600 text-white animate-pulse"
                                    : "bg-slate-700 text-white"
                              }`}
                            >
                              {translateFulfillmentEnum(
                                t,
                                "fleetbaseStatuses",
                                ord.status
                              )}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            {ord.driver_name ? (
                              <div>
                                <span className="font-medium text-foreground">
                                  {ord.driver_name}
                                </span>
                                {ord.driver_phone && (
                                  <span className="block font-mono text-[10px] text-muted-foreground" dir="ltr">
                                    {ord.driver_phone}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted-foreground italic">
                                {t("common.unassigned")}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs font-mono">
                            {(() => {
                              const trackingUrl = buildFleetbaseTrackingUrl(
                                ord.tracking_number,
                                fleetbaseConsoleUrl
                              );
                              if (!trackingUrl || !ord.tracking_number) {
                                return (
                                  <span className="text-muted-foreground italic">
                                    —
                                  </span>
                                );
                              }
                              return (
                                <Button
                                  asChild
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 font-mono text-xs font-semibold text-blue-700 hover:text-blue-800 hover:bg-blue-50 gap-1.5"
                                >
                                  <a
                                    href={trackingUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    dir="ltr"
                                    title={t("pages.fleetbase.orders.openTrackingTitle", {
                                      code: ord.tracking_number,
                                    })}
                                  >
                                    <span>{ord.tracking_number}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                </Button>
                              );
                            })()}
                          </TableCell>
                          <TableCell className="text-end">
                            <Link to="/fulfillment/tracking">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs gap-1"
                              >
                                <Navigation className="w-3.5 h-3.5" />
                                {t("pages.fleetbase.orders.trackBtn")}
                              </Button>
                            </Link>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
