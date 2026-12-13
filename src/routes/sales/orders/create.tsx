/**
 * Create Sales Order Route (/sales/orders/create)
 * Feature: 016-sales-management (T027)
 */

import React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Loader2, ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import {
  createSalesOrderServerFn,
  getSalesOrderFormOptionsServerFn,
} from '@/modules/sales/api/sales-orders.api';
import {
  SalesOrderWizard,
  type SalesOrderCreatePayload,
} from '@/modules/sales/components/orders/SalesOrderWizard';

export const Route = createFileRoute('/sales/orders/create')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales:seo.orderCreateTitle'),
      description: i18n.t('sales:seo.orderCreateDesc'),
    }),
  }),
  component: CreateSalesOrderPage,
});

function CreateSalesOrderPage() {
  const { t } = useTranslation('sales');
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: options, isLoading, error: loadError } = useQuery({
    queryKey: ['sales-order-form-options'],
    queryFn: () => getSalesOrderFormOptionsServerFn(),
  });

  const createMutation = useMutation({
    mutationFn: (payload: SalesOrderCreatePayload) =>
      createSalesOrderServerFn({
        data: {
          customerId: payload.customerId,
          branchId: payload.branchId || undefined,
          salesChannelId: payload.salesChannelId || undefined,
          orderDate: payload.orderDate,
          deliveryDate: payload.deliveryDate || undefined,
          notes: payload.notes || undefined,
          lines: payload.lines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            warehouseId: l.warehouseId,
            orderedQuantity: l.orderedQuantity,
            unitPrice: l.unitPrice,
            discountPercent: l.discountPercent || '0.00',
            taxRate: l.taxRate || '0.00',
            priceListId: l.priceListId ?? null,
            priceListVersionId: l.priceListVersionId ?? null,
            basePrice: l.basePrice ?? null,
            priceSource: l.priceSource ?? null,
            pricingSnapshot: l.pricingSnapshot ?? null,
            manualPriceReason: l.manualPriceReason ?? null,
          })),
        },
      }),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      toast.success(t('orders.create.toastSuccess', { orderNumber: created.orderNumber }));
      navigate({ to: '/sales/orders/$orderId', params: { orderId: created.id } });
    },
    onError: (err) => {
      const message =
        err instanceof Error ? err.message : t('orders.create.toastError');
      toast.error(message);
    },
  });

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/sales/orders">
            <ArrowLeft className="w-4 h-4 me-1 rtl:rotate-180" />
            {t('orders.create.backToOrders')}
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-primary" />
            {t('orders.create.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('orders.create.subtitle')}
          </p>
        </div>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="p-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            {t('orders.create.loading')}
          </CardContent>
        </Card>
      ) : loadError || !options ? (
        <Card className="border-destructive/40">
          <CardContent className="p-6 text-sm text-destructive">
            {loadError instanceof Error
              ? loadError.message
              : t('orders.create.loadError')}
          </CardContent>
        </Card>
      ) : (
        <SalesOrderWizard
          customers={options.customers}
          branches={options.branches}
          warehouses={options.warehouses}
          items={options.items}
          currency={options.currency}
          policy={options.policy}
          isSubmitting={createMutation.isPending}
          submitError={
            createMutation.error instanceof Error ? createMutation.error.message : null
          }
          onSubmitOrder={async (payload) => {
            await createMutation.mutateAsync(payload);
          }}
          onCancel={() => navigate({ to: '/sales/orders' })}
        />
      )}
    </div>
  );
}
