/**
 * Fulfillment Detail & Picking/Packing/Dispatch Route (/sales/fulfillment/$fulfillmentId)
 * Feature: 016-sales-management (T039)
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import {
  getFulfillmentByIdServerFn,
  updatePickingServerFn,
  verifyPackingServerFn,
  dispatchFulfillmentServerFn,
} from '@/modules/sales/api/sales-fulfillment.api';
import { PickingPackingView } from '@/modules/sales/components/fulfillment/PickingPackingView';
import { DispatchVerificationModal } from '@/modules/sales/components/fulfillment/DispatchVerificationModal';

export const Route = createFileRoute('/sales/fulfillment/$fulfillmentId')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales:seo.fulfillmentDetailTitle'),
      description: i18n.t('sales:seo.fulfillmentDetailDesc'),
    }),
  }),
  component: SalesFulfillmentDetailPage,
});

function SalesFulfillmentDetailPage() {
  const { t } = useTranslation('sales');
  const { fulfillmentId } = Route.useParams();
  const [dispatchOpen, setDispatchOpen] = useState(false);

  const { data: fulfillment, isLoading, refetch } = useQuery({
    queryKey: ['sales-fulfillment-detail', fulfillmentId],
    queryFn: () => getFulfillmentByIdServerFn({ data: { fulfillmentId } }),
  });

  const pickMutation = useMutation({
    mutationFn: (lines: Array<{ fulfillmentLineId: string; pickedQuantity: string }>) =>
      updatePickingServerFn({ data: { fulfillmentId, lines } }),
    onSuccess: () => refetch(),
  });

  const packMutation = useMutation({
    mutationFn: (lines: Array<{ fulfillmentLineId: string; packedQuantity: string }>) =>
      verifyPackingServerFn({ data: { fulfillmentId, lines } }),
    onSuccess: () => refetch(),
  });

  const dispatchMutation = useMutation({
    mutationFn: (notes: string) =>
      dispatchFulfillmentServerFn({
        data: {
          fulfillmentId,
          idempotencyKey: `GI-FUL-${fulfillmentId}-${Date.now()}`,
          notes: notes || undefined,
        },
      }),
    onSuccess: () => refetch(),
  });

  if (isLoading || !fulfillment) {
    return (
      <div className="p-6 text-center text-muted-foreground">
        {t('fulfillment.detail.loading')}
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/sales/fulfillment">
            <ArrowLeft className="w-4 h-4 me-1 rtl:rotate-180" />
            {t('fulfillment.detail.backToList')}
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Package className="w-6 h-6 text-primary" />
            {fulfillment.fulfillmentNumber}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('fulfillment.detail.subtitle', {
              orderNumber: fulfillment.orderNumber,
              customerName: fulfillment.customerName,
            })}
          </p>
        </div>
      </div>

      <PickingPackingView
        fulfillment={fulfillment}
        isBusy={pickMutation.isPending || packMutation.isPending || dispatchMutation.isPending}
        onSavePicking={async (lines) => {
          await pickMutation.mutateAsync(lines);
        }}
        onVerifyPacking={async (lines) => {
          await packMutation.mutateAsync(lines);
        }}
        onOpenDispatch={() => setDispatchOpen(true)}
      />

      <DispatchVerificationModal
        open={dispatchOpen}
        fulfillmentNumber={fulfillment.fulfillmentNumber}
        isBusy={dispatchMutation.isPending}
        onClose={() => setDispatchOpen(false)}
        onConfirmDispatch={async (notes) => {
          await dispatchMutation.mutateAsync(notes);
        }}
      />
    </div>
  );
}
