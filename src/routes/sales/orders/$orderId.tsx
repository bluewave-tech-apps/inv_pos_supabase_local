/**
 * Sales Order Detail Route (/sales/orders/$orderId)
 * Feature: 016-sales-management (T027)
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { FileText, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  getSalesOrderByIdServerFn,
  confirmSalesOrderServerFn,
  decideSalesApprovalServerFn,
} from '@/modules/sales/api/sales-orders.api';
import { SalesOrderDetailView } from '@/modules/sales/components/orders/SalesOrderDetailView';
import { OrderCancelModal } from '@/modules/sales/components/orders/OrderCancelModal';
import { InvoiceCreateModal } from '@/modules/sales/components/invoices/InvoiceCreateModal';

export const Route = createFileRoute('/sales/orders/$orderId')({
  component: SalesOrderDetailPage,
});

function SalesOrderDetailPage() {
  const { orderId } = Route.useParams();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);

  const { data: order, isLoading, refetch } = useQuery({
    queryKey: ['sales-order-detail', orderId],
    queryFn: () => getSalesOrderByIdServerFn({ data: { salesOrderId: orderId } }),
  });

  const confirmMutation = useMutation({
    mutationFn: () =>
      confirmSalesOrderServerFn({
        data: { salesOrderId: orderId, reservationExpiryHours: 72 },
      }),
    onSuccess: () => {
      toast.success('Sales order confirmed and stock reserved.');
      refetch();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to confirm sales order');
      refetch();
    },
  });

  const decideMutation = useMutation({
    mutationFn: (payload: { approvalId: string; decision: 'APPROVED' | 'REJECTED' }) =>
      decideSalesApprovalServerFn({ data: payload }),
    onSuccess: (_res, vars) => {
      toast.success(`Approval ${vars.decision.toLowerCase()}.`);
      refetch();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to process approval decision');
    },
  });

  if (isLoading || !order) {
    return (
      <div className="p-6 max-w-6xl mx-auto text-center text-muted-foreground">
        Loading sales order details...
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/sales/orders">
              <ArrowLeft className="w-4 h-4 mr-1" />
              Orders
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <FileText className="w-6 h-6 text-primary" />
              {order.orderNumber}
            </h1>
            <p className="text-sm text-muted-foreground">
              Customer: {order.customerName} · Branch: {order.branchName}
            </p>
          </div>
        </div>
      </div>

      <SalesOrderDetailView
        order={order}
        isBusy={confirmMutation.isPending || decideMutation.isPending}
        onConfirm={() => confirmMutation.mutate()}
        onApprove={(approvalId, decision) => decideMutation.mutate({ approvalId, decision })}
        onCancel={() => setCancelOpen(true)}
        onCreateInvoice={() => setInvoiceModalOpen(true)}
      />

      <OrderCancelModal
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        salesOrderId={order.id}
        orderNumber={order.orderNumber}
        onCancelled={() => refetch()}
      />

      <InvoiceCreateModal
        open={invoiceModalOpen}
        onOpenChange={setInvoiceModalOpen}
        defaultSalesOrderId={order.id}
        onCreated={() => refetch()}
      />
    </div>
  );
}
