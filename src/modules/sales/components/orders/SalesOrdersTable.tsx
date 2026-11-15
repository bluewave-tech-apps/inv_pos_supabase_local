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
  const columns = useMemo<ColumnDef<SalesOrderRow>[]>(
    () => [
      {
        accessorKey: 'orderNumber',
        header: 'Order #',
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
        header: 'Customer',
      },
      {
        accessorKey: 'branchName',
        header: 'Branch',
      },
      {
        accessorKey: 'orderDate',
        header: 'Date',
        cell: ({ row }) => new Date(row.original.orderDate).toLocaleDateString(),
      },
      {
        accessorKey: 'status',
        header: 'Order Status',
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Badge variant={getStatusVariant(row.original.status)}>{row.original.status}</Badge>
            {row.original.approvalStatus === 'PENDING' && (
              <Badge variant="outline" className="text-amber-600 border-amber-500">
                Approval Needed
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'fulfillmentStatus',
        header: 'Fulfillment',
        cell: ({ row }) => (
          <Badge variant="outline">{row.original.fulfillmentStatus || 'UNFULFILLED'}</Badge>
        ),
      },
      {
        accessorKey: 'paymentStatus',
        header: 'Payment',
        cell: ({ row }) => (
          <Badge variant={row.original.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
            {row.original.paymentStatus || 'UNPAID'}
          </Badge>
        ),
      },
      {
        accessorKey: 'grandTotal',
        header: () => <div className="text-right">Grand Total</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-medium">{row.original.grandTotal}</div>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => (
          <div className="text-right">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/sales/orders/$orderId" params={{ orderId: row.original.id }}>
                <Eye className="w-4 h-4 mr-1" />
                View
              </Link>
            </Button>
          </div>
        ),
      },
    ],
    []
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
                Loading sales orders...
              </TableCell>
            </TableRow>
          ) : table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="text-center py-8 text-muted-foreground">
                No sales orders found matching criteria.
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
