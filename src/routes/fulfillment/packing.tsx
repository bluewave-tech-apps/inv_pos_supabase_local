/**
 * Packing Operations Route View
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/packing
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { translateFulfillmentEnum } from '@/modules/fulfillment/utils/fulfillment-i18n';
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
import { Box, PackageCheck, ArrowLeft, ArrowRight, ClipboardCheck, ShieldCheck, Truck } from 'lucide-react';
import { toast } from 'sonner';

const PackingSearchSchema = z.object({
  fulfillmentId: z.string().optional(),
});

export const Route = createFileRoute('/fulfillment/packing')({
  validateSearch: (search) => PackingSearchSchema.parse(search),
  component: PackingOperationsPage,
  errorComponent: FulfillmentErrorBoundary,
});

function PackingOperationsPage() {
  const { t } = useTranslation('fulfillment');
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
        pkg
          ? t('pages.packing.toasts.packageCreatedWithNo', {
              packageNumber: pkg.packageNumber,
            })
          : t('pages.packing.toasts.packageCreated')
      );
      queryClient.invalidateQueries({ queryKey: ['packages', selectedFulfillmentId] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail', companyId, selectedFulfillmentId] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-packing'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : t('pages.packing.toasts.packageCreateError')
      );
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
      toast.success(t('pages.packing.toasts.packingCompleted'));
      setSelectedFulfillmentId(null);
      queryClient.invalidateQueries({ queryKey: ['fulfillments-packing'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : t('pages.packing.toasts.packingCompleteError')
      );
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
      toast.error(
        err instanceof Error ? err.message : t('pages.packing.toasts.loadAddressError')
      );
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
          className="mb-2 gap-1.5"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t('pages.packing.backToQueue')}
        </Button>
        {isLoadingActive ? (
          <div className="py-12 text-center text-muted-foreground">
            {t('pages.packing.loadingStation')}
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
            {t('pages.packing.notFound')}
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
                  {t('pages.packing.awaitingPickingAlert', {
                    count: awaitingPickingCount,
                  })}
                </span>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link to="/fulfillment/picking">{t('pages.packing.goToPicking')}</Link>
              </Button>
            </div>
          )}
          {awaitingQcCount > 0 && (
            <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                <span>
                  {t('pages.packing.awaitingQcAlert', {
                    count: awaitingQcCount,
                  })}
                </span>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link to="/fulfillment/quality">{t('pages.packing.goToQuality')}</Link>
              </Button>
            </div>
          )}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-bold flex items-center gap-2">
            <Box className="h-5 w-5 text-primary" />
            {t('pages.packing.queueTitle')}
          </CardTitle>
          <CardDescription>
            {requireQualityInspection
              ? t('pages.packing.queueDescWithQc')
              : t('pages.packing.queueDescNoQc')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingFulfillments ? (
            <div className="py-12 text-center text-muted-foreground">
              {t('pages.packing.loadingQueue')}
            </div>
          ) : readyToPack.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
              <PackageCheck className="h-10 w-10 mb-2 text-muted-foreground/50" />
              <p className="font-medium">{t('pages.packing.emptyTitle')}</p>
              <p className="text-sm">
                {requireQualityInspection
                  ? t('pages.packing.emptyDescWithQc')
                  : t('pages.packing.emptyDescNoQc')}
              </p>
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('pages.packing.columns.fulfillmentNo')}</TableHead>
                    <TableHead>{t('pages.packing.columns.salesOrder')}</TableHead>
                    <TableHead>{t('pages.packing.columns.warehouse')}</TableHead>
                    <TableHead>{t('pages.packing.columns.priority')}</TableHead>
                    <TableHead>{t('pages.packing.columns.status')}</TableHead>
                    <TableHead className="text-end">{t('pages.packing.columns.actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {readyToPack.map((f) => (
                    <TableRow key={f.id} className="hover:bg-muted/50">
                      <TableCell className="font-semibold text-primary" dir="ltr">
                        <Link
                          to="/fulfillment/orders/$fulfillmentId"
                          params={{ fulfillmentId: f.id }}
                          className="hover:underline"
                        >
                          {f.fulfillmentNumber}
                        </Link>
                      </TableCell>
                      <TableCell dir="ltr">{f.salesOrderNumber}</TableCell>
                      <TableCell>{f.warehouseName}</TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {translateFulfillmentEnum(t, 'priorities', f.priority)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {translateFulfillmentEnum(t, 'statuses', f.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          size="sm"
                          className="gap-1.5"
                          onClick={() => setSelectedFulfillmentId(f.id)}
                        >
                          {t('pages.packing.openStationBtn')}
                          <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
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
              {t('pages.packing.packedReadyTitle', {
                count: packedReadyForShipment.length,
              })}
            </CardTitle>
            <CardDescription>
              {t('pages.packing.packedReadyDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('pages.packing.columns.fulfillmentNo')}</TableHead>
                    <TableHead>{t('pages.packing.columns.salesOrder')}</TableHead>
                    <TableHead>{t('pages.packing.columns.warehouse')}</TableHead>
                    <TableHead>{t('pages.packing.columns.packages')}</TableHead>
                    <TableHead className="text-end">{t('common.action')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {packedReadyForShipment.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-semibold text-primary" dir="ltr">
                        <Link
                          to="/fulfillment/orders/$fulfillmentId"
                          params={{ fulfillmentId: f.id }}
                          className="hover:underline"
                        >
                          {f.fulfillmentNumber}
                        </Link>
                      </TableCell>
                      <TableCell dir="ltr">{f.salesOrderNumber}</TableCell>
                      <TableCell>{f.warehouseName}</TableCell>
                      <TableCell>
                        {t('pages.packing.packagesCount', { count: f.packagesCount })}
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          size="sm"
                          className="gap-1.5"
                          onClick={() => handleOpenCreateShipment(f.id, f.fulfillmentNumber)}
                        >
                          <Truck className="h-3.5 w-3.5" />
                          {t('pages.packing.createShipmentBtn')}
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
