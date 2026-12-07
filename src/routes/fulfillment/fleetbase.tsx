/**
 * Fleetbase Integration & Fleet Hub Route View
 * Displays connected user account, internal places, order configs, and live orders
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/fleetbase
 */

import React, { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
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
});

function FleetbaseHubPage() {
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
    toast.info("Refreshing Fleetbase data...");
    await Promise.all([
      refetchAccount(),
      refetchConfigs(),
      refetchPlaces(),
      refetchOrders(),
    ]);
    toast.success("Fleetbase connection data refreshed");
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
                Fleetbase Fleet Hub
              </h1>
              <Badge className="bg-emerald-600 text-white text-[11px] gap-1 px-2 py-0.5">
                <CheckCircle2 className="w-3 h-3" /> Live Docker Bridge
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Bridge between fulfillment operations, local driver dispatch, and
              Fleetbase API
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
            Sync Deliery OPS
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
              Open Delivery Tracking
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
                Connected Fleetbase Account & Environment
              </CardTitle>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className="font-mono text-[10px] bg-white"
              >
                Host: {accountInfo?.host || "http://localhost:8000"}
              </Badge>
              <Badge
                variant="outline"
                className="font-mono text-[10px] bg-white flex items-center gap-1"
              >
                <Key className="w-3 h-3 text-amber-500" /> Key: flb_live_...qkMJ
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          {isLoadingAccount ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              Checking Fleetbase credentials...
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
                    Organization
                  </p>
                  <p className="text-sm font-bold text-foreground">
                    {accountInfo?.name || "Bluewave Shipping"}
                  </p>
                  <p className="text-[11px] text-muted-foreground font-mono">
                    ID: {accountInfo?.id}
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
                    Account Owner
                  </p>
                  <p className="text-sm font-bold text-foreground">
                    {accountInfo?.owner?.name || "Ahmed Medo"}
                  </p>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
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
                    Contact & Region
                  </p>
                  <p className="text-sm font-bold text-foreground">
                    {accountInfo?.owner?.phone || "+201032724048"}
                  </p>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Globe className="w-3 h-3" /> Country: Egypt (
                    {accountInfo?.owner?.country || "EG"})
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
                    Fleet Timezone
                  </p>
                  <p className="text-sm font-bold text-foreground">
                    {accountInfo?.timezone || "Africa/Cairo"}
                  </p>
                  <p className="text-[11px] text-emerald-600 font-medium">
                    Status: {accountInfo?.owner?.status || "Active"}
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
            Order Types ({orderConfigs.length})
          </TabsTrigger>
          <TabsTrigger value="places" className="gap-2 text-xs">
            <MapPin className="w-3.5 h-3.5" />
            Internal Addresses & Places ({places.length})
          </TabsTrigger>
          <TabsTrigger value="orders" className="gap-2 text-xs">
            <Navigation className="w-3.5 h-3.5" />
            Live Fleetbase Orders ({orders.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Order Types (Order Configs) */}
        <TabsContent value="order-configs" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span>Fleetbase Order Configurations & Workflow Flows</span>
                <Badge variant="outline" className="text-xs font-mono">
                  GET /v1/order-configs
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                Workflow templates configured in Fleetbase. When dispatching a
                fulfillment shipment, the operator selects one of these
                workflows.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingConfigs ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Loading order configs...
                </div>
              ) : orderConfigs.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
                  No order configurations returned from Fleetbase.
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
                          <p className="text-[10px] font-mono text-muted-foreground">
                            {cfg.namespace}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className="bg-blue-50 text-blue-700 text-[10px]"
                        >
                          v{cfg.version || "0.0.1"}
                        </Badge>
                      </div>

                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {cfg.description || "No description provided."}
                      </p>

                      {/* Workflow Flow Steps */}
                      <div className="space-y-1.5 pt-2 border-t">
                        <span className="text-[11px] font-semibold text-muted-foreground block">
                          Lifecycle Flow ({cfg.flow?.length || 0} stages):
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
                              {idx + 1}. {step.status}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Tags */}
                      {cfg.tags && cfg.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {cfg.tags.map((t) => (
                            <span
                              key={t}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground"
                            >
                              #{t}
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
                    <span>Internal Fleetbase Addresses & Hubs</span>
                    <Badge variant="secondary" className="font-mono text-xs">
                      {places.length}
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Registered places in Fleetbase used as origin hubs and
                    destination dropoff points
                  </CardDescription>
                </div>
                <div className="relative w-72">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search places by name, city, street..."
                    value={placeSearch}
                    onChange={(e) => setPlaceSearch(e.target.value)}
                    className="pl-8 h-8 text-xs"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {isLoadingPlaces ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Loading addresses...
                </div>
              ) : filteredPlaces.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
                  No places found matching search query.
                </div>
              ) : (
                <div className="rounded-lg border overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead className="text-xs font-semibold">
                          Place / Hub Name
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          Address String
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          City & Province
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          Country
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          Coordinates (Lng, Lat)
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          Phone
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
                                  {place.name || "Unnamed Place"}
                                </span>
                                <span className="block font-mono text-[10px] text-muted-foreground">
                                  {place.id}
                                </span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                            {place.address || place.street1 || "N/A"}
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
                          <TableCell className="text-xs font-mono text-muted-foreground">
                            {place.location?.coordinates ? (
                              <span>
                                {place.location.coordinates[0].toFixed(4)},{" "}
                                {place.location.coordinates[1].toFixed(4)}
                              </span>
                            ) : (
                              <span className="italic">Not geocoded</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {place.phone ? (
                              <span className="font-mono">{place.phone}</span>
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
                <span>Active Fleetbase Orders Surveillance</span>
                <Badge variant="secondary" className="font-mono text-xs">
                  {orders.length}
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time orders in Fleetbase with their current dispatch
                status, assigned driver, and tracking codes
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoadingOrders ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Loading live orders...
                </div>
              ) : orders.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
                  No orders currently found in Fleetbase.
                </div>
              ) : (
                <div className="rounded-lg border overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead className="text-xs font-semibold">
                          Fleetbase Order ID
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          Workflow Type
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          Pickup Hub
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          Destination
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          Status
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          Assigned Driver
                        </TableHead>
                        <TableHead className="text-xs font-semibold">
                          Tracking Code
                        </TableHead>
                        <TableHead className="text-right text-xs font-semibold">
                          Action
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orders.map((ord) => (
                        <TableRow key={ord.id} className="hover:bg-muted/30">
                          <TableCell className="text-xs font-mono font-medium">
                            <div>
                              <span className="font-bold text-foreground">
                                {ord.id}
                              </span>
                              {ord.internal_id && (
                                <span className="block text-[10px] text-muted-foreground">
                                  Ref: {ord.internal_id}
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
                              {ord.status?.toUpperCase()}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            {ord.driver_name ? (
                              <div>
                                <span className="font-medium text-foreground">
                                  {ord.driver_name}
                                </span>
                                {ord.driver_phone && (
                                  <span className="block font-mono text-[10px] text-muted-foreground">
                                    {ord.driver_phone}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted-foreground italic">
                                Unassigned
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
                                    title={`Open Fleetbase tracking page for ${ord.tracking_number}`}
                                  >
                                    <span>{ord.tracking_number}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                </Button>
                              );
                            })()}
                          </TableCell>
                          <TableCell className="text-right">
                            <Link to="/fulfillment/tracking">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs gap-1"
                              >
                                <Navigation className="w-3.5 h-3.5" />
                                Track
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
