/**
 * Packing Operations Route View
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/packing
 */

import React, { useEffect, useState } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  createPackageFn,
  completePackingFn,
  listPackagesForFulfillmentFn,
} from '@/modules/fulfillment/api/fulfillment-packing.server';
import {
  listFulfillmentsFn,
  getFulfillmentByIdFn,
} from '@/modules/fulfillment/api/fulfillment-allocation.server';
import { getFulfillmentSettingsFn } from '@/modules/fulfillment/api/fulfillment-settings.server';
import { PackingStation } from '@/modules/fulfillment/components/packing/PackingStation';
import {
  CreateShipmentModal,
  type DefaultShippingAddressInput,
} from '@/modules/fulfillment/components/shipments/CreateShipmentModal';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Box, PackageCheck, ArrowRight, ClipboardCheck, ShieldCheck, Truck } from 'lucide-react';
import { toast } from 'sonner';

const PackingSearchSchema = z.object({
  fulfillmentId: z.string().optional(),
});

export const Route = createFileRoute('/fulfillment/packing')({
  validateSearch: (search) => PackingSearchSchema.parse(search),
  component: PackingOperationsPage,
});

function PackingOperationsPage() {
  const { fulfillmentId: searchFulfillmentId } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedFulfillmentId, setSelectedFulfillmentId] = useState<string | null>(
    searchFulfillmentId ?? null
  );
  const [shipmentTarget, setShipmentTarget] = useState<{
    id: string;
    fulfillmentNumber: string;
    defaultAddress: DefaultShippingAddressInput | null;
  } | null>(null);

  const companyId = '1';

  useEffect(() => {
    if (searchFulfillmentId) {
      setSelectedFulfillmentId(searchFulfillmentId);
    }
  }, [searchFulfillmentId]);

  const { data: settings } = useQuery({
    queryKey: ['fulfillment-settings', companyId],
    queryFn: () => getFulfillmentSettingsFn({ data: { companyId } }),
  });

  const requireQualityInspection = Boolean(settings?.requireQualityInspection);

  // 1. Fetch fulfillments
  const { data: fulfillments = [], isLoading: isLoadingFulfillments } = useQuery({
    queryKey: ['fulfillments-packing', companyId],
    queryFn: () => listFulfillmentsFn({ data: { companyId } }),
  });

  const readyToPack = fulfillments.filter((f) => {
    if (f.status === 'QUALITY_PASSED' || f.status === 'PACKING') {
      return true;
    }
    if (!requireQualityInspection && f.status === 'PICKED') {
      return true;
    }
    return false;
  });

  const awaitingPickingCount = fulfillments.filter(
    (f) =>
      f.status === 'RESERVED' ||
      f.status === 'ALLOCATED' ||
      f.status === 'PARTIALLY_FULFILLED'
  ).length;

  const awaitingQcCount = requireQualityInspection
    ? fulfillments.filter((f) => f.status === 'PICKED').length
    : 0;

  const packedReadyForShipment = fulfillments.filter(
    (f) => f.status === 'PACKED' && (f.shipmentsCount ?? 0) === 0
  );

  // 2. Fetch full fulfillment details when one is selected
  const { data: activeFulfillment, isLoading: isLoadingActive } = useQuery({
    queryKey: ['fulfillment-detail', companyId, selectedFulfillmentId],
    queryFn: () =>
      selectedFulfillmentId
        ? getFulfillmentByIdFn({ data: { id: selectedFulfillmentId, companyId } })
        : null,
    enabled: !!selectedFulfillmentId,
  });

  // 3. Fetch packages for the active fulfillment
  const { data: packages = [] } = useQuery({
    queryKey: ['packages', selectedFulfillmentId],
    queryFn: () =>
      selectedFulfillmentId
        ? listPackagesForFulfillmentFn({ data: { fulfillmentId: selectedFulfillmentId, companyId } })
        : [],
    enabled: !!selectedFulfillmentId,
  });

  // 4. Mutations
  const createPackageMutation = useMutation({
    mutationFn: async (params: any) => {
      if (!selectedFulfillmentId) return;
      return await createPackageFn({
        data: {
          data: {
            companyId,
            fulfillmentId: selectedFulfillmentId,
            ...params,
          },
        },
      });
    },
    onSuccess: (pkg) => {
      toast.success(
        pkg ? `Package ${pkg.packageNumber} created` : 'Package created'
      );
      queryClient.invalidateQueries({ queryKey: ['packages', selectedFulfillmentId] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail', companyId, selectedFulfillmentId] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-packing'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create package');
    },
  });

  const completePackingMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFulfillmentId) return;
      return await completePackingFn({
        data: {
          data: {
            companyId,
            fulfillmentId: selectedFulfillmentId,
            sealPackages: true,
          },
        },
      });
    },
    onSuccess: () => {
      toast.success('Packing completed — ready to create shipment');
      setSelectedFulfillmentId(null);
      queryClient.invalidateQueries({ queryKey: ['fulfillments-packing'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to complete packing');
    },
  });

  const handleOpenCreateShipment = async (fulfillmentId: string, fulfillmentNumber: string) => {
    try {
      const detail = await getFulfillmentByIdFn({
        data: { id: fulfillmentId, companyId },
      });
      setShipmentTarget({
        id: fulfillmentId,
        fulfillmentNumber,
        defaultAddress: detail?.defaultShippingAddress ?? null,
      });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load fulfillment address');
    }
  };

  if (selectedFulfillmentId) {
    return (
      <div className="container mx-auto p-6 space-y-4">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSelectedFulfillmentId(null);
            if (searchFulfillmentId) {
              navigate({ to: '/fulfillment/packing', search: {} });
            }
          }}
          className="mb-2"
        >
          ← Back to Packing Queue
        </Button>
        {isLoadingActive ? (
          <div className="py-12 text-center text-muted-foreground">
            Loading packing station...
          </div>
        ) : activeFulfillment ? (
          <PackingStation
            fulfillment={activeFulfillment as any}
            packages={packages as any}
            isSubmitting={createPackageMutation.isPending || completePackingMutation.isPending}
            onCreatePackage={async (params) => {
              await createPackageMutation.mutateAsync(params);
            }}
            onCompletePacking={async () => {
              await completePackingMutation.mutateAsync();
            }}
          />
        ) : (
          <div className="py-12 text-center text-destructive">
            Fulfillment not found.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      {(awaitingPickingCount > 0 || awaitingQcCount > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {awaitingPickingCount > 0 && (
            <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-primary shrink-0" />
                <span>
                  <strong>{awaitingPickingCount}</strong> reserved fulfillment(s) must complete warehouse picking before packing.
                </span>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link to="/fulfillment/picking">Go to Picking</Link>
              </Button>
            </div>
          )}
          {awaitingQcCount > 0 && (
            <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                <span>
                  <strong>{awaitingQcCount}</strong> picked fulfillment(s) require Quality Inspection before packing.
                </span>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link to="/fulfillment/quality">Go to Quality</Link>
              </Button>
            </div>
          )}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-bold flex items-center gap-2">
            <Box className="h-5 w-5 text-primary" />
            Packing Station Queue
          </CardTitle>
          <CardDescription>
            {requireQualityInspection
              ? 'Orders with passed quality inspections ready for multi-package packing and barcode label generation'
              : 'Picked or quality-passed orders ready for multi-package packing and barcode label generation'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingFulfillments ? (
            <div className="py-12 text-center text-muted-foreground">Loading packing queue...</div>
          ) : readyToPack.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
              <PackageCheck className="h-10 w-10 mb-2 text-muted-foreground/50" />
              <p className="font-medium">No orders ready for packing</p>
              <p className="text-sm">
                Complete warehouse picking{requireQualityInspection ? ' and quality inspection' : ''} to advance orders into the packing station.
              </p>
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fulfillment #</TableHead>
                    <TableHead>Sales Order</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {readyToPack.map((f) => (
                    <TableRow key={f.id} className="hover:bg-muted/50">
                      <TableCell className="font-semibold text-primary">
                        <Link
                          to="/fulfillment/orders/$fulfillmentId"
                          params={{ fulfillmentId: f.id }}
                          className="hover:underline"
                        >
                          {f.fulfillmentNumber}
                        </Link>
                      </TableCell>
                      <TableCell>{f.salesOrderNumber}</TableCell>
                      <TableCell>{f.warehouseName}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{f.priority}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{f.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          className="gap-1.5"
                          onClick={() => setSelectedFulfillmentId(f.id)}
                        >
                          Open Packing Station
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {packedReadyForShipment.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Truck className="h-4 w-4 text-primary" />
              Packed — Ready for Shipment ({packedReadyForShipment.length})
            </CardTitle>
            <CardDescription>
              Sealed fulfillments ready for shipment creation, Goods Issue, and dispatch handover
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fulfillment #</TableHead>
                    <TableHead>Sales Order</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead>Packages</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {packedReadyForShipment.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-semibold text-primary">
                        <Link
                          to="/fulfillment/orders/$fulfillmentId"
                          params={{ fulfillmentId: f.id }}
                          className="hover:underline"
                        >
                          {f.fulfillmentNumber}
                        </Link>
                      </TableCell>
                      <TableCell>{f.salesOrderNumber}</TableCell>
                      <TableCell>{f.warehouseName}</TableCell>
                      <TableCell>{f.packagesCount} pkg</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          className="gap-1.5"
                          onClick={() => handleOpenCreateShipment(f.id, f.fulfillmentNumber)}
                        >
                          <Truck className="h-3.5 w-3.5" />
                          Create Shipment
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {shipmentTarget && (
        <CreateShipmentModal
          isOpen={!!shipmentTarget}
          fulfillmentId={shipmentTarget.id}
          fulfillmentNumber={shipmentTarget.fulfillmentNumber}
          companyId={companyId}
          defaultAddress={shipmentTarget.defaultAddress}
          onClose={() => setShipmentTarget(null)}
          onCreated={() => {
            navigate({ to: '/fulfillment/shipments' });
          }}
        />
      )}
    </div>
  );
}
