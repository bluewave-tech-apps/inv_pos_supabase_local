/**
 * Supplier Purchasing & Goods Receipt Master Profile Tab
 * Feature: 009-supplier-management (US9: T060)
 * @module modules/suppliers/components/profile/SupplierPurchasingTab
 */

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { ShoppingBag, Truck, DollarSign, PackageCheck, Clock, ExternalLink } from 'lucide-react';
import {
  getSupplierPurchaseOrdersServerFn,
  getSupplierGoodsReceiptsServerFn,
  getSupplierPurchasingMetricsServerFn,
} from '../../api/supplier-purchasing.api';
import type { SupplierDetailDTO } from '../../types/supplier.types';
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext';

interface SupplierPurchasingTabProps {
  supplier: SupplierDetailDTO;
}

export const SupplierPurchasingTab: React.FC<SupplierPurchasingTabProps> = ({ supplier }) => {
  const companyCurrency = useCompanyCurrency();
  const [activeSubView, setActiveSubView] = useState<'orders' | 'receipts'>('orders');

  // Purchasing metrics
  const { data: metrics } = useQuery({
    queryKey: ['supplier-purchasing-metrics', supplier.id],
    queryFn: async () => {
      return await getSupplierPurchasingMetricsServerFn({ data: supplier.id });
    },
  });

  // Purchase Orders
  const { data: orders = [], isLoading: isLoadingOrders } = useQuery({
    queryKey: ['supplier-purchase-orders', supplier.id],
    queryFn: async () => {
      return await getSupplierPurchaseOrdersServerFn({ data: supplier.id });
    },
  });

  // Goods Receipts
  const { data: receipts = [], isLoading: isLoadingReceipts } = useQuery({
    queryKey: ['supplier-goods-receipts', supplier.id],
    queryFn: async () => {
      return await getSupplierGoodsReceiptsServerFn({ data: supplier.id });
    },
  });

  const formatMoney = (val: string) => {
    const num = parseFloat(val) || 0;
    return `${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${supplier.currencyCode || companyCurrency.code}`;
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">Lifetime Spend</span>
              <span className="text-lg font-bold text-foreground font-mono mt-0.5 block">
                {metrics ? formatMoney(metrics.totalSpendAmount) : '—'}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">Total Orders Placed</span>
              <span className="text-lg font-bold text-foreground font-mono mt-0.5 block">
                {metrics ? metrics.totalOrdersCount : '—'}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/40">
              <ShoppingBag className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">Open Orders in Flight</span>
              <span className="text-lg font-bold text-amber-600 font-mono mt-0.5 block">
                {metrics ? metrics.openOrdersCount : '—'}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/40">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">Completed Receipts</span>
              <span className="text-lg font-bold text-emerald-600 font-mono mt-0.5 block">
                {metrics ? metrics.completedReceiptsCount : '—'}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40">
              <PackageCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Table Card */}
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              variant={activeSubView === 'orders' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setActiveSubView('orders')}
              className="h-8 text-xs gap-1.5"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Purchase Orders ({orders.length})</span>
            </Button>
            <Button
              variant={activeSubView === 'receipts' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setActiveSubView('receipts')}
              className="h-8 text-xs gap-1.5"
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Goods Receipts ({receipts.length})</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {activeSubView === 'orders' ? (
            isLoadingOrders ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                Loading orders...
              </div>
            ) : orders.length === 0 ? (
              <div className="text-center py-8 text-xs text-muted-foreground border border-dashed rounded-lg bg-muted/20">
                No purchase orders recorded for this vendor.
              </div>
            ) : (
              <div className="rounded-lg border border-border/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="text-xs">PO Number</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                      <TableHead className="text-xs">Order Date</TableHead>
                      <TableHead className="text-xs">Delivery Due</TableHead>
                      <TableHead className="text-xs">Warehouse / Branch</TableHead>
                      <TableHead className="text-xs text-right">Order Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.map((po) => (
                      <TableRow key={po.id} className="text-xs">
                        <TableCell className="font-mono font-semibold text-foreground">
                          {po.poNumber}
                        </TableCell>
                        <TableCell>
                          <span className="font-semibold text-[11px] px-2 py-0.5 rounded-full bg-muted text-foreground">
                            {po.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground font-mono">
                          {po.orderDate}
                        </TableCell>
                        <TableCell className="text-muted-foreground font-mono">
                          {po.expectedDeliveryDate || '—'}
                        </TableCell>
                        <TableCell>
                          <span className="font-medium text-foreground block">{po.warehouseName}</span>
                          <span className="text-[10px] text-muted-foreground block">{po.branchName}</span>
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-foreground">
                          {formatMoney(po.grandTotal)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )
          ) : isLoadingReceipts ? (
            <div className="text-center py-8 text-xs text-muted-foreground">
              Loading receipts...
            </div>
          ) : receipts.length === 0 ? (
            <div className="text-center py-8 text-xs text-muted-foreground border border-dashed rounded-lg bg-muted/20">
              No goods receipts recorded for this vendor.
            </div>
          ) : (
            <div className="rounded-lg border border-border/80 overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead className="text-xs">Receipt Number</TableHead>
                    <TableHead className="text-xs">Purchase Order</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs">Delivery Note</TableHead>
                    <TableHead className="text-xs">Received Date</TableHead>
                    <TableHead className="text-xs">Receiving Warehouse</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receipts.map((rcpt) => (
                    <TableRow key={rcpt.id} className="text-xs">
                      <TableCell className="font-mono font-semibold text-foreground">
                        {rcpt.receiptNumber}
                      </TableCell>
                      <TableCell className="font-mono text-muted-foreground">
                        {rcpt.poNumber}
                      </TableCell>
                      <TableCell>
                        <span className="font-semibold text-[11px] px-2 py-0.5 rounded-full bg-muted text-foreground">
                          {rcpt.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground font-mono">
                        {rcpt.deliveryNoteNumber || '—'}
                      </TableCell>
                      <TableCell className="text-muted-foreground font-mono">
                        {rcpt.receivedDate}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">
                        {rcpt.warehouseName}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

