/**
 * Quality Inspection Route View
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/quality
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listQualityInspectionsFn,
  recordQualityInspectionFn,
  approveQualityOverrideFn,
} from '@/modules/fulfillment/api/fulfillment-quality.server';
import { getFulfillmentByIdFn } from '@/modules/fulfillment/api/fulfillment-allocation.server';
import {
  QualityInspectionTable,
  type QualityInspectionRow,
} from '@/modules/fulfillment/components/quality/QualityInspectionTable';
import { QualityInspectionForm } from '@/modules/fulfillment/components/quality/QualityInspectionForm';
import type { FulfillmentDTO } from '@/modules/fulfillment/types/fulfillment.types';

export const Route = createFileRoute('/fulfillment/quality')({
  component: QualityInspectionPage,
});

function QualityInspectionPage() {
  const queryClient = useQueryClient();
  const [activeFulfillment, setActiveFulfillment] = useState<FulfillmentDTO | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const companyId = '1';

  const { data: inspections = [], isLoading } = useQuery({
    queryKey: ['quality-inspections', companyId],
    queryFn: () => listQualityInspectionsFn({ data: { companyId } }),
  });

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
    onSuccess: () => {
      setIsFormOpen(false);
      setActiveFulfillment(null);
      queryClient.invalidateQueries({ queryKey: ['quality-inspections'] });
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
      queryClient.invalidateQueries({ queryKey: ['quality-inspections'] });
    },
  });

  const handleOpenInspection = async (fulfillmentId: string) => {
    const full = await getFulfillmentByIdFn({
      data: { id: fulfillmentId, companyId },
    });
    if (full) {
      setActiveFulfillment(full as any);
      setIsFormOpen(true);
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <QualityInspectionTable
        inspections={inspections as any}
        isLoading={isLoading}
        onInspectFulfillment={handleOpenInspection}
        onOverrideInspection={(inspection) => {
          const reason = prompt('Enter supervisor override justification:');
          if (reason && reason.trim().length >= 10) {
            overrideMutation.mutate({ inspectionId: inspection.id, reason });
          } else if (reason) {
            alert('Override justification must be at least 10 characters.');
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
