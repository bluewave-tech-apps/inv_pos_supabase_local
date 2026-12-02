/**
 * Quality Inspection Route View
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/quality
 */

import React, { useEffect, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  listQualityInspectionsFn,
  recordQualityInspectionFn,
  approveQualityOverrideFn,
} from '@/modules/fulfillment/api/fulfillment-quality.server';
import {
  getFulfillmentByIdFn,
  listFulfillmentsFn,
} from '@/modules/fulfillment/api/fulfillment-allocation.server';
import { QualityInspectionTable } from '@/modules/fulfillment/components/quality/QualityInspectionTable';
import { QualityInspectionForm } from '@/modules/fulfillment/components/quality/QualityInspectionForm';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { FulfillmentDTO } from '@/modules/fulfillment/types/fulfillment.types';

const QualitySearchSchema = z.object({
  fulfillmentId: z.string().optional(),
});

export const Route = createFileRoute('/fulfillment/quality')({
  validateSearch: (search) => QualitySearchSchema.parse(search),
  component: QualityInspectionPage,
});

function QualityInspectionPage() {
  const { fulfillmentId: searchFulfillmentId } = Route.useSearch();
  const queryClient = useQueryClient();
  const [activeFulfillment, setActiveFulfillment] = useState<FulfillmentDTO | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const companyId = '1';

  const { data: inspections = [], isLoading } = useQuery({
    queryKey: ['quality-inspections', companyId],
    queryFn: () => listQualityInspectionsFn({ data: { companyId } }),
  });

  const { data: fulfillments = [] } = useQuery({
    queryKey: ['fulfillments-quality', companyId],
    queryFn: () => listFulfillmentsFn({ data: { companyId } }),
  });

  const awaitingInspection = fulfillments.filter(
    (f) => f.status === 'PICKED' || f.status === 'QUALITY_FAILED'
  );

  const handleOpenInspection = async (fulfillmentId: string) => {
    try {
      const full = await getFulfillmentByIdFn({
        data: { id: fulfillmentId, companyId },
      });
      if (full) {
        setActiveFulfillment(full as any);
        setIsFormOpen(true);
      } else {
        toast.error(`Fulfillment #${fulfillmentId} not found`);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load fulfillment for inspection');
    }
  };

  useEffect(() => {
    if (searchFulfillmentId) {
      void handleOpenInspection(searchFulfillmentId);
    }
  }, [searchFulfillmentId]);

  const recordMutation = useMutation({
    mutationFn: async (items: any) => {
      if (!activeFulfillment) return;
      return await recordQualityInspectionFn({
        data: {
          data: {
            companyId,
            fulfillmentId: activeFulfillment.id,
            items,
          },
        },
      });
    },
    onSuccess: (res) => {
      toast.success(
        res
          ? `Quality inspection ${res.inspectionNumber} recorded (${res.overallOutcome})`
          : 'Quality inspection recorded'
      );
      setIsFormOpen(false);
      setActiveFulfillment(null);
      queryClient.invalidateQueries({ queryKey: ['quality-inspections'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-quality'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-packing'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to record quality inspection');
    },
  });

  const overrideMutation = useMutation({
    mutationFn: async ({ inspectionId, reason }: { inspectionId: string; reason: string }) => {
      return await approveQualityOverrideFn({
        data: {
          data: {
            companyId,
            qualityInspectionId: inspectionId,
            overrideReason: reason,
            acceptedQuantityOverrides: [],
          },
        },
      });
    },
    onSuccess: () => {
      toast.success('Quality override approved — fulfillment ready for packing');
      queryClient.invalidateQueries({ queryKey: ['quality-inspections'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-quality'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-packing'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to approve quality override');
    },
  });

  return (
    <div className="container mx-auto p-6 space-y-6">
      {awaitingInspection.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Fulfillments Awaiting Quality Inspection ({awaitingInspection.length})
            </CardTitle>
            <CardDescription>
              Picked fulfillments ready for quality audit or reinspection before packing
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
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {awaitingInspection.map((f) => (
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
                      <TableCell className="font-mono text-xs">{f.salesOrderNumber}</TableCell>
                      <TableCell>{f.warehouseName}</TableCell>
                      <TableCell>
                        <Badge variant={f.status === 'QUALITY_FAILED' ? 'destructive' : 'secondary'}>
                          {f.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          className="gap-1.5"
                          onClick={() => handleOpenInspection(f.id)}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Inspect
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

      <QualityInspectionTable
        inspections={inspections as any}
        isLoading={isLoading}
        onInspectFulfillment={handleOpenInspection}
        onOverrideInspection={(inspection) => {
          const reason = prompt('Enter supervisor override justification (min 10 chars):');
          if (reason && reason.trim().length >= 10) {
            overrideMutation.mutate({ inspectionId: inspection.id, reason: reason.trim() });
          } else if (reason) {
            toast.error('Override justification must be at least 10 characters.');
          }
        }}
      />

      <QualityInspectionForm
        isOpen={isFormOpen}
        fulfillment={activeFulfillment}
        isSubmitting={recordMutation.isPending}
        onClose={() => {
          setIsFormOpen(false);
          setActiveFulfillment(null);
        }}
        onSubmitInspection={async (items) => {
          await recordMutation.mutateAsync(items);
        }}
      />
    </div>
  );
}
