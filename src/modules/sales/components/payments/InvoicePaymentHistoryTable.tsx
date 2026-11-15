import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface AllocationRecord {
  id: string;
  paymentTransactionId: string;
  paymentNumber: string;
  paymentMethod: string;
  paymentReference?: string | null;
  allocatedAmount: string;
  allocatedAt: string;
}

interface InvoicePaymentHistoryTableProps {
  allocations: AllocationRecord[];
  title?: string;
}

export const InvoicePaymentHistoryTable: React.FC<InvoicePaymentHistoryTableProps> = ({
  allocations,
  title = 'Payment Allocation History',
}) => {
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Payment #</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>Allocated At</TableHead>
              <TableHead className="text-right">Allocated Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {allocations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                  No payments allocated yet.
                </TableCell>
              </TableRow>
            ) : (
              allocations.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono font-medium">
                    {row.paymentNumber}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{row.paymentMethod}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.paymentReference || '—'}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(row.allocatedAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold text-emerald-700">
                    ${Number(row.allocatedAmount).toFixed(2)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};
