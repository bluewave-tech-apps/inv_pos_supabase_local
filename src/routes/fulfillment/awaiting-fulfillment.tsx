/**
 * Awaiting Fulfillment Route
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/awaiting-fulfillment
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { translateFulfillmentEnum } from '@/modules/fulfillment/utils/fulfillment-i18n';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  listAwaitingFulfillmentFn,
  listCandidateWarehousesFn,
  createFulfillmentFn,
  allocateFulfillmentFn,
} from '@/modules/fulfillment/api/fulfillment-allocation.server';
import {
  OrdersAwaitingFulfillmentTable,
  type AwaitingOrder,
} from '@/modules/fulfillment/components/allocation/OrdersAwaitingFulfillmentTable';
import {
  WarehouseAllocationModal,
  type WarehouseCandidate,
} from '@/modules/fulfillment/components/allocation/WarehouseAllocationModal';

const AwaitingFulfillmentSearchSchema = z.object({
  search: z.string().optional(),
});

export const Route = createFileRoute('/fulfillment/awaiting-fulfillment')({
  validateSearch: (search) => AwaitingFulfillmentSearchSchema.parse(search),
  component: AwaitingFulfillmentPage,
  errorComponent: FulfillmentErrorBoundary,
});

function AwaitingFulfillmentPage() {
  const { t } = useTranslation('fulfillment');
  const { search } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState<AwaitingOrder | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Server functions resolve companyId from authenticated tenant context
  const companyId = '1';

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['awaiting-fulfillment', companyId],
    queryFn: () => listAwaitingFulfillmentFn({ data: { companyId } }),
  });

  const { data: warehouses = [] } = useQuery<WarehouseCandidate[]>({
    queryKey: ['fulfillment-candidate-warehouses'],
    queryFn: () => listCandidateWarehousesFn(),
  });

  const allocateMutation = useMutation({
    mutationFn: async ({
      orderId,
      warehouseId,
      priority,
    }: {
      orderId: string;
      warehouseId: string;
      priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
    }) => {
      const order = orders.find((o) => o.id === orderId);
      if (!order) throw new Error(t('pages.awaitingFulfillment.errors.orderNotFound'));

      const allRemaining = order.lines
        .map((l) => ({
          ...l,
          remainingQty:
            l.remainingToAllocate ?? Math.max(0, l.orderedQuantity - l.fulfilledQuantity),
        }))
        .filter((l) => l.remainingQty > 0);

      const matchingWhLines = allRemaining.filter((l) => l.warehouseId === warehouseId);
      const hasMultipleWarehouses = new Set(allRemaining.map((l) => l.warehouseId)).size > 1;
      const selectedLines =
        hasMultipleWarehouses && matchingWhLines.length > 0 ? matchingWhLines : allRemaining;

      const linesToAllocate = selectedLines.map((l) => ({
        salesOrderLineId: l.id,
        inventoryItemId: l.inventoryItemId,
        requestedQuantity: l.remainingQty,
        unitOfMeasureId: l.unitOfMeasureId || '1',
      }));

      if (linesToAllocate.length === 0) {
        throw new Error(t('pages.awaitingFulfillment.errors.allLinesAllocated'));
      }

      // 1. Create fulfillment
      const createdFulfillment = await createFulfillmentFn({
        data: {
          data: {
            companyId,
            salesOrderId: orderId,
            warehouseId,
            priority,
            lines: linesToAllocate,
          },
        },
      });

      // 2. Allocate & Reserve stock (reuses existing SALES_ORDER reservation when applicable)
      return await allocateFulfillmentFn({
        data: {
          data: {
            companyId,
            fulfillmentId: createdFulfillment.id,
            targetWarehouseId: warehouseId,
            idempotencyKey: `alloc-${createdFulfillment.id}-${Date.now()}`,
          },
        },
      });
    },
    onSuccess: (res) => {
      setIsModalOpen(false);
      setSelectedOrder(null);
      toast.success(
        t('pages.awaitingFulfillment.toasts.allocated', {
          fulfillmentNumber: res.fulfillmentNumber,
          status: translateFulfillmentEnum(t, 'statuses', res.status),
        })
      );
      queryClient.invalidateQueries({ queryKey: ['awaiting-fulfillment'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-allocation'] });
      queryClient.invalidateQueries({ queryKey: ['sales-order-detail'] });
    },
    onError: (err: any) => {
      toast.error(err?.message || t('pages.awaitingFulfillment.toasts.allocateError'));
    },
  });

  const handleOpenAllocation = (order: AwaitingOrder) => {
    setSelectedOrder(order);
    setIsModalOpen(true);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <OrdersAwaitingFulfillmentTable
        orders={orders as any}
        isLoading={isLoading}
        initialSearch={search ?? ''}
        onSelectOrderForFulfillment={handleOpenAllocation}
        onViewOrderDetails={(orderId) =>
          navigate({ to: '/sales/orders/$orderId', params: { orderId } })
        }
      />

      <WarehouseAllocationModal
        isOpen={isModalOpen}
        order={selectedOrder}
        warehouses={warehouses}
        isSubmitting={allocateMutation.isPending}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedOrder(null);
        }}
        onConfirmAllocation={async (params) => {
          await allocateMutation.mutateAsync(params);
        }}
      />
    </div>
  );
}
