/**
 * Multi-Warehouse Fulfillment Dashboard Component
 * Feature: 016-sales-management (T038)
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Eye, Package, Truck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatLocaleDate, formatLocaleNumber } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';

interface FulfillmentDashboardProps {
  fulfillments: Array<{
    id: string;
    fulfillmentNumber: string;
    orderNumber: string;
    customerName: string;
    warehouseName: string;
    status: string;
    createdAt: string;
    lines: Array<{ requestedQuantity: string; dispatchedQuantity: string }>;
  }>;
  isLoading?: boolean;
}

export function FulfillmentDashboard({ fulfillments, isLoading }: FulfillmentDashboardProps) {
  const { t, i18n } = useTranslation('sales');

  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('fulfillment.dashboard.colFulfillment')}</TableHead>
            <TableHead>{t('fulfillment.dashboard.colOrder')}</TableHead>
            <TableHead>{t('fulfillment.dashboard.colCustomer')}</TableHead>
            <TableHead>{t('fulfillment.dashboard.colWarehouse')}</TableHead>
            <TableHead>{t('fulfillment.dashboard.colStatus')}</TableHead>
            <TableHead className="text-end">{t('fulfillment.dashboard.colLines')}</TableHead>
            <TableHead>{t('fulfillment.dashboard.colCreated')}</TableHead>
            <TableHead className="text-end">{t('fulfillment.dashboard.colAction')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                {t('fulfillment.dashboard.loading')}
              </TableCell>
            </TableRow>
          ) : fulfillments.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                <Package className="w-6 h-6 mx-auto mb-2 opacity-40" />
                {t('fulfillment.dashboard.empty')}
              </TableCell>
            </TableRow>
          ) : (
            fulfillments.map((f) => (
              <TableRow key={f.id}>
                <TableCell className="font-mono font-medium">
                  <Link
                    to="/sales/fulfillment/$fulfillmentId"
                    params={{ fulfillmentId: f.id }}
                    className="text-primary hover:underline"
                  >
                    {f.fulfillmentNumber}
                  </Link>
                </TableCell>
                <TableCell className="font-mono">{f.orderNumber}</TableCell>
                <TableCell>{f.customerName}</TableCell>
                <TableCell>{f.warehouseName}</TableCell>
                <TableCell>
                  <Badge variant={f.status === 'DISPATCHED' ? 'default' : 'outline'}>
                    {f.status === 'DISPATCHED' && <Truck className="w-3 h-3 me-1" />}
                    {translateSalesEnum(t, 'fulfillmentStatus', f.status)}
                  </Badge>
                </TableCell>
                <TableCell className="text-end font-mono">
                  {formatLocaleNumber(f.lines.length, i18n.language)}
                </TableCell>
                <TableCell>{formatLocaleDate(f.createdAt, i18n.language)}</TableCell>
                <TableCell className="text-end">
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/sales/fulfillment/$fulfillmentId" params={{ fulfillmentId: f.id }}>
                      <Eye className="w-4 h-4 me-1" />
                      {t('fulfillment.dashboard.process')}
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
