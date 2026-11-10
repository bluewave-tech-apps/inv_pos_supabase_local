/**
 * Sales Invoice Detail Route
 * Feature: 010-transactions-management (US2: T028)
 */

import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Receipt, ArrowLeft, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getSalesInvoiceByIdServerFn } from '@/modules/sales/api/sales-orders.api';

export const Route = createFileRoute('/sales/invoices/$invoiceId')({
  component: SalesInvoiceDetailPage,
});

function SalesInvoiceDetailPage() {
  const { invoiceId } = Route.useParams();

  const { data: invoice, isLoading } = useQuery({
    queryKey: ['sales-invoice-detail', invoiceId],
    queryFn: () => getSalesInvoiceByIdServerFn({ data: { invoiceId } }),
  });

  if (isLoading || !invoice) {
    return (
      <div className="p-6 text-center text-muted-foreground">
        Loading invoice details...
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/sales/invoices">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Receipt className="w-6 h-6 text-primary" />
              Invoice {invoice.invoiceNumber}
            </h1>
            <p className="text-xs text-muted-foreground">
              Customer: <strong>{invoice.customerName}</strong> • Warehouse: {invoice.warehouseName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline">{invoice.status}</Badge>
          <Badge variant={invoice.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
            {invoice.paymentStatus}
          </Badge>
          <Link to="/returns/new">
            <Button variant="outline" size="sm">
              <RotateCcw className="w-4 h-4 mr-1" />
              Create Return
            </Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-base">Invoice Line Items & Return Eligibility</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU / Item</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">Sold Qty</TableHead>
                <TableHead className="text-right">Returned Qty</TableHead>
                <TableHead className="text-right">Returnable Qty</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Line Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoice.lines.map((line: any) => (
                <TableRow key={line.id}>
                  <TableCell>
                    <div className="font-medium">{line.itemName}</div>
                    <div className="text-xs font-mono text-muted-foreground">
                      {line.itemSku}
                    </div>
                  </TableCell>
                  <TableCell>{line.warehouseName}</TableCell>
                  <TableCell className="text-right">{Number(line.quantity).toFixed(2)}</TableCell>
                  <TableCell className="text-right">{Number(line.returnedQuantity).toFixed(2)}</TableCell>
                  <TableCell className="text-right font-medium text-emerald-600">
                    {Number(line.returnableQuantity).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right">${Number(line.unitPrice).toFixed(2)}</TableCell>
                  <TableCell className="text-right font-semibold">
                    ${Number(line.lineTotal).toFixed(2)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

