/**
 * Create Sales Order Route (/sales/orders/create)
 * Feature: 016-sales-management (T027)
 */

import React from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ArrowLeft, ShoppingBag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  createSalesOrderServerFn,
  getSalesOrderFormOptionsServerFn,
} from '@/modules/sales/api/sales-orders.api';
import { SalesOrderWizard } from '@/modules/sales/components/orders/SalesOrderWizard';

export const Route = createFileRoute('/sales/orders/create')({
  component: CreateSalesOrderPage,
});

function CreateSalesOrderPage() {
  const navigate = useNavigate();

  const { data: options, isLoading } = useQuery({
    queryKey: ['sales-order-form-options'],
    queryFn: () => getSalesOrderFormOptionsServerFn(),
  });

  const createMutation = useMutation({
    mutationFn: (payload: any) =>
      createSalesOrderServerFn({
        data: {
          customerId: payload.customerId,
          branchId: payload.branchId,
          deliveryDate: payload.deliveryDate || undefined,
          notes: payload.notes || undefined,
          lines: payload.lines.map((l: any) => ({
            inventoryItemId: l.inventoryItemId,
            warehouseId: l.warehouseId,
            orderedQuantity: l.orderedQuantity,
            unitPrice: l.unitPrice,
            discountPercent: l.discountPercent || '0.00',
            taxRate: l.taxRate || '0.00',
          })),
        },
      }),
    onSuccess: (created) => {
      navigate({ to: '/sales/orders/$orderId', params: { orderId: created.id } });
    },
  });

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/sales/orders">
            <ArrowLeft className="w-4 h-4 mr-1" />
            Orders
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-primary" />
            New Commercial Sales Order
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure customer, branch, warehouse line allocations, discounts, and taxes.
          </p>
        </div>
      </div>

      {isLoading || !options ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            Loading catalog, customers, and warehouse allocations...
          </CardContent>
        </Card>
      ) : (
        <SalesOrderWizard
          customers={options.customers}
          branches={options.branches}
          warehouses={options.warehouses}
          items={options.items}
          isSubmitting={createMutation.isPending}
          onSubmitOrder={async (payload) => {
            await createMutation.mutateAsync(payload);
          }}
          onCancel={() => navigate({ to: '/sales/orders' })}
        />
      )}
    </div>
  );
}
