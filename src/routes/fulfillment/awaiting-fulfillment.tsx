/**
 * Awaiting Fulfillment Route
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/awaiting-fulfillment
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listAwaitingFulfillmentFn,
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

export const Route = createFileRoute('/fulfillment/awaiting-fulfillment')({
  component: AwaitingFulfillmentPage,
});

function AwaitingFulfillmentPage() {
  const queryClient = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState<AwaitingOrder | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // In a multi-tenant app, companyId is typically resolved from user auth context
  const companyId = '1';

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['awaiting-fulfillment', companyId],
    queryFn: () => listAwaitingFulfillmentFn({ data: { companyId } }),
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
      if (!order) throw new Error('Order not found');

      // 1. Create fulfillment
      const createdFulfillment = await createFulfillmentFn({
        data: {
          data: {
            companyId,
            salesOrderId: orderId,
            warehouseId,
            priority,
            lines: order.lines.map((l) => ({
              salesOrderLineId: l.id,
              inventoryItemId: l.inventoryItemId,
              requestedQuantity: l.orderedQuantity,
              unitOfMeasureId: '1',
            })),
          },
        },
      });

      // 2. Allocate & Reserve stock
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
    onSuccess: () => {
      setIsModalOpen(false);
      setSelectedOrder(null);
      queryClient.invalidateQueries({ queryKey: ['awaiting-fulfillment'] });
    },
  });

  const handleOpenAllocation = (order: AwaitingOrder) => {
    setSelectedOrder(order);
    setIsModalOpen(true);
  };

  // Mock available warehouses for the modal
  const warehouses: WarehouseCandidate[] = [
    {
      id: '1',
      name: 'Main Distribution Center',
      branchName: 'Headquarters',
      isCentral: true,
      canFullyFulfill: true,
    },
    {
      id: '2',
      name: 'Downtown Annex Warehouse',
      branchName: 'Downtown Branch',
      isCentral: false,
      canFullyFulfill: false,
    },
  ];

  return (
    <div className="container mx-auto p-6 space-y-6">
      <OrdersAwaitingFulfillmentTable
        orders={orders as any}
        isLoading={isLoading}
        onSelectOrderForFulfillment={handleOpenAllocation}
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
