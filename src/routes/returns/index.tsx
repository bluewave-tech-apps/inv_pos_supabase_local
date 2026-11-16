/**
 * Sales Returns List Route
 * Feature: 010-transactions-management (US4: T039)
 */

import React, { useState } from 'react';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { RotateCcw, Plus, Search, RefreshCw, ArrowLeftRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { listSalesReturnsServerFn } from '@/modules/returns/api/sales-returns.api';

export const Route = createFileRoute('/returns/')({
  beforeLoad: () => {
    throw redirect({ to: '/refunds/list' });
  },
  component: SalesReturnsListPage,
});

function SalesReturnsListPage() {
  const [search, setSearch] = useState('');

  const { data: returns = [], isLoading, refetch } = useQuery({
    queryKey: ['sales-returns', search],
    queryFn: () =>
      listSalesReturnsServerFn({
        data: { search: search || undefined, limit: 50 },
      }),
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <RotateCcw className="w-6 h-6 text-primary" />
            Sales Returns & Merchandise Inspections
          </h1>
          <p className="text-sm text-muted-foreground">
            Track returned customer items, multi-condition stock dispositions, and credit notes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/returns/exchanges">
            <Button variant="outline" size="sm">
              <ArrowLeftRight className="w-4 h-4 mr-1.5" />
              Product Exchanges
            </Button>
          </Link>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Refresh
          </Button>
          <Link to="/returns/new">
            <Button size="sm">
              <Plus className="w-4 h-4 mr-1.5" />
              New Sales Return
            </Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by return number or original invoice number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Return #</TableHead>
                <TableHead>Original Invoice</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Dispositions</TableHead>
                <TableHead className="text-right">Total Refund</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    Loading sales returns...
                  </TableCell>
                </TableRow>
              ) : returns.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    No sales returns recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                returns.map((ret: any) => (
                  <TableRow key={ret.id}>
                    <TableCell className="font-mono font-medium">{ret.returnNumber}</TableCell>
                    <TableCell className="font-mono">{ret.originalInvoiceNumber}</TableCell>
                    <TableCell>{ret.customerName}</TableCell>
                    <TableCell>{new Date(ret.returnDate).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{ret.status}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {ret.lines.map((l: any) => (
                          <Badge key={l.id} variant="secondary" className="text-[10px]">
                            {l.condition} → {l.targetStockStatus}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-semibold">
                      ${Number(ret.totalRefundAmount).toFixed(2)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

