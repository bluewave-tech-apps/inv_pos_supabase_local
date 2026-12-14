/**
 * Manager Delivery Review Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T060
 * @module routes/fulfillment/review
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listPendingReviewsFn,
  reviewDeliveryOutcomeFn,
} from '@/modules/fulfillment/api/delivery-review.server';
import { DeliveryReviewModal } from '@/modules/fulfillment/components/review/DeliveryReviewModal';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, Eye, CheckCircle2, Clock } from 'lucide-react';
import { toast } from 'sonner';

export const Route = createFileRoute('/fulfillment/review')({
  component: DeliveryReviewPage,
  errorComponent: FulfillmentErrorBoundary,
});

function DeliveryReviewPage() {
  const { t } = useTranslation('fulfillment');
  const queryClient = useQueryClient();
  const [selectedShipment, setSelectedShipment] = useState<any | null>(null);

  const companyId = '1';

  const { data: shipments = [], isLoading } = useQuery({
    queryKey: ['pending-delivery-reviews', companyId],
    queryFn: () => listPendingReviewsFn({ data: { companyId } }),
  });

  const reviewMutation = useMutation({
    mutationFn: (params: {
      shipmentId: string;
      reviewStatus: 'APPROVED' | 'REJECTED';
      rejectionReasonCode?: string;
      rejectionNotes?: string;
    }) =>
      reviewDeliveryOutcomeFn({
        data: {
          data: {
            companyId,
            shipmentId: params.shipmentId,
            reviewStatus: params.reviewStatus,
            rejectionReasonCode: params.rejectionReasonCode,
            rejectionNotes: params.rejectionNotes,
          },
          reviewerEmployeeId: '1',
        },
      }),
    onSuccess: (_, vars) => {
      toast.success(
        vars.reviewStatus === 'APPROVED'
          ? t('pages.review.toasts.approved')
          : t('pages.review.toasts.rejected')
      );
      queryClient.invalidateQueries({ queryKey: ['pending-delivery-reviews'] });
    },
    onError: (err: any) => {
      toast.error(err.message || t('pages.review.toasts.reviewError'));
    },
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-purple-50 text-purple-600 border border-purple-200">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('pages.review.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('pages.review.subtitle')}
          </p>
        </div>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg">{t('pages.review.cardTitle')}</CardTitle>
          <CardDescription>
            {t('pages.review.cardDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground">
              {t('pages.review.loading')}
            </div>
          ) : shipments.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground border rounded-lg border-dashed">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              {t('pages.review.empty')}
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('pages.review.columns.shipmentNo')}</TableHead>
                    <TableHead>{t('pages.review.columns.fulfillmentRef')}</TableHead>
                    <TableHead>{t('pages.review.columns.recipient')}</TableHead>
                    <TableHead>{t('pages.review.columns.destination')}</TableHead>
                    <TableHead>{t('pages.review.columns.podEvidence')}</TableHead>
                    <TableHead>{t('pages.review.columns.status')}</TableHead>
                    <TableHead className="text-end">{t('pages.review.columns.actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shipments.map((s: any) => (
                    <TableRow key={s.id} className="hover:bg-muted/50">
                      <TableCell className="font-mono font-medium text-xs" dir="ltr">
                        {s.shipmentNumber}
                      </TableCell>
                      <TableCell className="font-mono text-xs" dir="ltr">
                        {s.fulfillment?.fulfillmentNumber || t('common.na')}
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {s.addressSnapshot?.recipientName || t('pages.review.directCustomer')}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {s.addressSnapshot?.city}, {s.addressSnapshot?.street}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="flex gap-1.5">
                          {s.proofOfDelivery?.photoAssetUrl && (
                            <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700">
                              {t('pages.review.evidence.photo')}
                            </Badge>
                          )}
                          {s.proofOfDelivery?.signatureAssetUrl && (
                            <Badge variant="outline" className="text-[10px] bg-purple-50 text-purple-700">
                              {t('pages.review.evidence.signature')}
                            </Badge>
                          )}
                          {s.proofOfDelivery?.otpCode && (
                            <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700">
                              {t('pages.review.evidence.otp')}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className="bg-purple-600 text-white text-xs">
                          <Clock className="w-3 h-3 me-1" /> {t('statuses.AWAITING_REVIEW')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => setSelectedShipment(s)}
                          className="text-xs h-8 bg-purple-600 hover:bg-purple-700 text-white"
                        >
                          <Eye className="w-3.5 h-3.5 me-1" /> {t('pages.review.reviewPodBtn')}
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

      <DeliveryReviewModal
        isOpen={!!selectedShipment}
        onClose={() => setSelectedShipment(null)}
        shipment={
          selectedShipment
            ? {
                id: selectedShipment.id.toString(),
                shipmentNumber: selectedShipment.shipmentNumber,
                fulfillmentNumber: selectedShipment.fulfillment?.fulfillmentNumber,
                recipientName:
                  selectedShipment.addressSnapshot?.recipientName ||
                  t('pages.review.customerFallback'),
                city: selectedShipment.addressSnapshot?.city || '',
                street: selectedShipment.addressSnapshot?.street || '',
                proofOfDelivery: selectedShipment.proofOfDelivery,
              }
            : null
        }
        onApprove={async (id) => {
          await reviewMutation.mutateAsync({ shipmentId: id, reviewStatus: 'APPROVED' });
        }}
        onReject={async (params) => {
          await reviewMutation.mutateAsync({
            shipmentId: params.shipmentId,
            reviewStatus: 'REJECTED',
            rejectionReasonCode: params.rejectionReasonCode,
            rejectionNotes: params.rejectionNotes,
          });
        }}
      />
    </div>
  );
}
