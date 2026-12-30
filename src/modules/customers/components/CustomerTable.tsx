import React, { useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { Eye, Pencil, Building2, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import type { CustomerDto } from '../types/customer.types';
import {
  CustomerApprovalBadge,
  CustomerCreditHoldBadge,
  CustomerStatusBadge,
  CustomerWalkinBadge,
} from './CustomerStatusBadge';

interface CustomerTableProps {
  items: CustomerDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  isLoading?: boolean;
  onPageChange: (page: number) => void;
}

export function CustomerTable({
  items,
  total,
  page,
  pageSize,
  totalPages,
  isLoading,
  onPageChange,
}: CustomerTableProps) {
  const { t } = useTranslation('customers');

  const columns = useMemo<ColumnDef<CustomerDto>[]>(
    () => [
      {
        accessorKey: 'customerCode',
        header: t('fields.customerCode', 'Code'),
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 font-mono text-xs font-medium">
            {row.original.customerType === 'BUSINESS' ? (
              <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
            ) : (
              <User className="h-3.5 w-3.5 text-muted-foreground" />
            )}
            <span>{row.original.customerCode}</span>
          </div>
        ),
      },
      {
        accessorKey: 'displayName',
        header: t('fields.displayName', 'Customer'),
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                to="/customers/$customerId"
                params={{ customerId: row.original.id }}
                className="font-medium hover:underline text-primary"
              >
                {row.original.displayName}
              </Link>
              {row.original.isWalkin && <CustomerWalkinBadge />}
              {row.original.isCreditHold && <CustomerCreditHoldBadge />}
            </div>
            {row.original.businessDetails?.legalName && (
              <p className="text-xs text-muted-foreground">
                {row.original.businessDetails.legalName}
              </p>
            )}
            {row.original.tags.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {row.original.tags.slice(0, 3).map((tag) => (
                  <Badge key={tag.id} variant="outline" className="text-[10px] px-1.5 py-0">
                    {tag.name}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'contact',
        header: 'Contact',
        cell: ({ row }) => (
          <div className="text-xs space-y-0.5">
            <div>{row.original.phone || '—'}</div>
            <div className="text-muted-foreground">{row.original.email || '—'}</div>
          </div>
        ),
      },
      {
        accessorKey: 'customerGroupName',
        header: t('fields.group', 'Group'),
        cell: ({ row }) =>
          row.original.customerGroupName ? (
            <Badge variant="secondary">{row.original.customerGroupName}</Badge>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          ),
      },
      {
        id: 'credit',
        header: t('fields.creditLimit', 'Credit'),
        cell: ({ row }) =>
          row.original.allowCreditSales ? (
            <span className="text-xs font-mono">
              {Number(row.original.creditLimit).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Cash Only</span>
          ),
      },
      {
        accessorKey: 'status',
        header: t('fields.status', 'Status'),
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            <CustomerStatusBadge status={row.original.status} />
            <CustomerApprovalBadge approvalStatus={row.original.approvalStatus} />
          </div>
        ),
      },
      {
        id: 'actions',
        header: t('actions.actions', 'Actions'),
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <Button variant="ghost" size="icon" asChild title={t('actions.view', 'View details')}>
              <Link
                to="/customers/$customerId"
                params={{ customerId: row.original.id }}
                aria-label={`${t('actions.view', 'View')} ${row.original.displayName}`}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            {!row.original.isWalkin && row.original.status !== 'MERGED' && (
              <PermissionGate permission="customers.update">
                <Button variant="ghost" size="icon" asChild title={t('actions.edit', 'Edit')}>
                  <Link
                    to="/customers/$customerId/edit"
                    params={{ customerId: row.original.id }}
                    aria-label={`${t('actions.edit', 'Edit')} ${row.original.displayName}`}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </PermissionGate>
            )}
          </div>
        ),
      },
    ],
    [t]
  );

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    pageCount: totalPages,
  });

  return (
    <div className="space-y-3">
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
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  Loading customers...
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  {t('messages.noResults', 'No customers found matching the current filters.')}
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

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div>
          Showing {items.length === 0 ? 0 : (page - 1) * pageSize + 1}–
          {Math.min(page * pageSize, total)} of {total} customers
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {page} of {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
