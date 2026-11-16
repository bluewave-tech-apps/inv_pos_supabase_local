/**
 * Create New Sales Return Route
 * Feature: 010-transactions-management (US4: T039)
 */

import React, { useState } from 'react';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { RotateCcw, ArrowLeft, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { listSalesInvoicesServerFn } from '@/modules/sales/api/sales-orders.api';
import { createSalesReturnServerFn } from '@/modules/returns/api/sales-returns.api';
import { ReturnItemWizard } from '@/modules/returns/components/ReturnItemWizard';

export const Route = createFileRoute('/returns/new')({
  beforeLoad: () => {
    throw redirect({ to: '/refunds/new' });
  },
  component: NewSalesReturnPage,
});

function NewSalesReturnPage() {
  const navigate = useNavigate();
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');

  const { data: invoicesData } = useQuery({
    queryKey: ['return-eligible-invoices', invoiceSearch],
    queryFn: () =>
      listSalesInvoicesServerFn({
        data: {
          status: 'POSTED',
          search: invoiceSearch || undefined,
          pageSize: 25,
        },
      }),
  });

  const invoices = invoicesData?.items || [];
  const selectedInvoice =
    invoices.find((inv: any) => inv.id === selectedInvoiceId) || invoices[0] || null;

  const createReturnMutation = useMutation({
    mutationFn: (payload: any) =>
      createSalesReturnServerFn({
        data: {
          ...payload,
          autoPost: true,
          idempotencyKey: `SRN-UI-${Date.now()}`,
        },
      }),
    onSuccess: () => {
      navigate({ to: '/returns' });
    },
  });

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/returns">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <RotateCcw className="w-6 h-6 text-primary" />
              Create Sales Return & Inspection
            </h1>
            <p className="text-xs text-muted-foreground">
              Select a posted invoice, inspect returned items, and route to sellable or damaged/quarantine stock.
            </p>
          </div>
        </div>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-3 items-center">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search original invoice number..."
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <select
            value={selectedInvoice?.id || ''}
            onChange={(e) => setSelectedInvoiceId(e.target.value)}
            className="h-9 rounded-md border bg-background px-3 text-xs min-w-[260px]"
          >
            {invoices.length === 0 && <option value="">No Posted Invoices Found</option>}
            {invoices.map((inv: any) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoiceNumber} — {inv.customerName} (${Number(inv.grandTotal).toFixed(2)})
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {selectedInvoice && (
        <ReturnItemWizard
          invoice={selectedInvoice}
          isSubmitting={createReturnMutation.isPending}
          onSubmitReturn={async (payload) => {
            await createReturnMutation.mutateAsync(payload);
          }}
        />
      )}
    </div>
  );
}

