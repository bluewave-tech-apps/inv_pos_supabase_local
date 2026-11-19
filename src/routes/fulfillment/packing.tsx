/**
 * Packing Operations Route View
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/packing
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createPackageFn,
  completePackingFn,
  listPackagesForFulfillmentFn,
} from '@/modules/fulfillment/api/fulfillment-packing.server';
import {
  listFulfillmentsFn,
  getFulfillmentByIdFn,
} from '@/modules/fulfillment/api/fulfillment-allocation.server';
import { PackingStation } from '@/modules/fulfillment/components/packing/PackingStation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Box, PackageCheck, ArrowRight } from 'lucide-react';
import type { FulfillmentDTO, PackageDTO } from '@/modules/fulfillment/types/fulfillment.types';

export const Route = createFileRoute('/fulfillment/packing')({
  component: PackingOperationsPage,
});

function PackingOperationsPage() {
  const queryClient = useQueryClient();
  const [selectedFulfillmentId, setSelectedFulfillmentId] = useState<string | null>(null);

  const companyId = '1';

  // 1. Fetch fulfillments ready to pack
  const { data: fulfillments = [], isLoading: isLoadingFulfillments } = useQuery({
    queryKey: ['fulfillments-packing', companyId],
    queryFn: () => listFulfillmentsFn({ data: { companyId } }),
  });

  const readyToPack = fulfillments.filter(
    (f) =>
      f.status === 'PICKED' ||
      f.status === 'QUALITY_PASSED' ||
      f.status === 'PACKING' ||
      f.status === 'RESERVED'
  );

  // 2. Fetch full fulfillment details when one is selected
  const { data: activeFulfillment, isLoading: isLoadingActive } = useQuery({
    queryKey: ['fulfillment-detail', selectedFulfillmentId],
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packages', selectedFulfillmentId] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail', selectedFulfillmentId] });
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
      setSelectedFulfillmentId(null);
      queryClient.invalidateQueries({ queryKey: ['fulfillments-packing'] });
    },
  });

  if (selectedFulfillmentId && activeFulfillment) {
    return (
      <div className="container mx-auto p-6 space-y-4">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSelectedFulfillmentId(null)}
          className="mb-2"
        >
          ← Back to Packing Queue
        </Button>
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
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-bold flex items-center gap-2">
            <Box className="h-5 w-5 text-primary" />
            Packing Station Queue
          </CardTitle>
          <CardDescription>
            Orders with completed picking or quality inspections ready for multi-package packing and barcode label generation
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingFulfillments ? (
            <div className="py-12 text-center text-muted-foreground">Loading packing queue...</div>
          ) : readyToPack.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
              <PackageCheck className="h-10 w-10 mb-2 text-muted-foreground/50" />
              <p className="font-medium">No orders ready for packing</p>
              <p className="text-sm">Complete warehouse picking tasks to advance orders into packing station.</p>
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
                      <TableCell className="font-semibold text-primary">{f.fulfillmentNumber}</TableCell>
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
    </div>
  );
}
