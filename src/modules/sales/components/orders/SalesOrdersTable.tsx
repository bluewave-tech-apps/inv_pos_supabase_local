/**
 * Sales Orders TanStack Table Component
 * Feature: 016-sales-management (T026)
 */

import React, { useMemo } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
} from '@tanstack/react-table';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Eye } from 'lucide-react';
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
import { formatLocaleCurrency, formatLocaleDate } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';

export interface SalesOrderRow {
  id: string;
  orderNumber: string;
  customerName: string;
  branchName: string;
  orderDate: string;
  status: string;
  approvalStatus?: string;
  fulfillmentStatus?: string;
  paymentStatus?: string;
  grandTotal: string;
}

interface SalesOrdersTableProps {
  orders: SalesOrderRow[];
  isLoading?: boolean;
}

function getStatusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'COMPLETED' || status === 'FULFILLED') return 'default';
  if (status === 'CANCELLED') return 'destructive';
  if (status === 'PENDING_APPROVAL' || status === 'DRAFT') return 'outline';
  return 'secondary';
}

export function SalesOrdersTable({ orders, isLoading }: SalesOrdersTableProps) {
  const { t, i18n } = useTranslation('sales');

  const columns = useMemo<ColumnDef<SalesOrderRow>[]>(
    () => [
      {
        accessorKey: 'orderNumber',
        header: t('orders.table.colOrderNumber'),
        cell: ({ row }) => (
          <Link
            to="/sales/orders/$orderId"
            params={{ orderId: row.original.id }}
            className="font-mono font-medium text-primary hover:underline"
          >
            {row.original.orderNumber}
          </Link>
        ),
      },
      {
        accessorKey: 'customerName',
        header: t('orders.table.colCustomer'),
      },
      {
        accessorKey: 'branchName',
        header: t('orders.table.colBranch'),
      },
      {
        accessorKey: 'orderDate',
        header: t('orders.table.colDate'),
        cell: ({ row }) => formatLocaleDate(row.original.orderDate, i18n.language),
      },
      {
        accessorKey: 'status',
        header: t('orders.table.colOrderStatus'),
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Badge variant={getStatusVariant(row.original.status)}>
              {translateSalesEnum(t, 'orderStatus', row.original.status)}
            </Badge>
            {row.original.approvalStatus === 'PENDING' && (
              <Badge variant="outline" className="text-amber-600 border-amber-500">
                {t('orders.table.approvalNeeded')}
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'fulfillmentStatus',
        header: t('orders.table.colFulfillment'),
        cell: ({ row }) => (
          <Badge variant="outline">
            {translateSalesEnum(
              t,
              'fulfillmentRollupStatus',
              row.original.fulfillmentStatus || 'UNFULFILLED'
            )}
          </Badge>
        ),
      },
      {
        accessorKey: 'paymentStatus',
        header: t('orders.table.colPayment'),
        cell: ({ row }) => (
          <Badge variant={row.original.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
            {translateSalesEnum(t, 'paymentStatus', row.original.paymentStatus || 'UNPAID')}
          </Badge>
        ),
      },
      {
        accessorKey: 'grandTotal',
        header: () => <div className="text-end">{t('orders.table.colGrandTotal')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono font-medium">
            {formatLocaleCurrency(row.original.grandTotal, 'EGP', i18n.language)}
          </div>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-end">{t('orders.table.colActions')}</div>,
        cell: ({ row }) => (
          <div className="text-end">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/sales/orders/$orderId" params={{ orderId: row.original.id }}>
                <Eye className="w-4 h-4 me-1" />
                {t('orders.table.view')}
              </Link>
            </Button>
          </div>
        ),
      },
    ],
    [t, i18n.language]
  );

  const table = useReactTable({
    data: orders,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id}>
              {hg.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="text-center py-8 text-muted-foreground">
                {t('orders.table.loading')}
              </TableCell>
            </TableRow>
          ) : table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="text-center py-8 text-muted-foreground">
                {t('orders.table.empty')}
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
