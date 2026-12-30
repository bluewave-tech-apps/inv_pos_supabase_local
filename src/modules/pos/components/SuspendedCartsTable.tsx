import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { Play, XCircle, Clock, ShoppingBag } from 'lucide-react';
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
import type { PosSuspendedCartDto } from '../types/pos.types';

export interface SuspendedCartsTableProps {
  carts: PosSuspendedCartDto[];
  onResume: (cart: PosSuspendedCartDto) => void;
  onCancel?: (cart: PosSuspendedCartDto) => void;
  isBusyId?: string | null;
}

export function SuspendedCartsTable({
  carts,
  onResume,
  onCancel,
  isBusyId,
}: SuspendedCartsTableProps) {
  const { t, i18n } = useTranslation('pos');
  const isAr = i18n.language.startsWith('ar');
  const columns = useMemo<ColumnDef<PosSuspendedCartDto>[]>(
    () => [
      {
        accessorKey: 'cartReference',
        header: t('cartOps.suspendedTable.colReference'),
        cell: ({ row }) => (
          <div>
            <span className="font-mono font-semibold text-xs">{row.original.cartReference}</span>
            {row.original.notes && (
              <p className="text-[11px] text-muted-foreground line-clamp-1">{row.original.notes}</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'customerName',
        header: t('cartOps.suspendedTable.colCustomer'),
        cell: ({ row }) => (
          <span className="text-xs">
            {row.original.customerName || t('cartOps.suspendedTable.walkinCustomer')}
          </span>
        ),
      },
      {
        id: 'items',
        header: t('cartOps.suspendedTable.colItems'),
        cell: ({ row }) => (
          <span className="flex items-center gap-1 text-xs">
            <ShoppingBag className="h-3.5 w-3.5 text-muted-foreground" />
            {t('cartOps.suspendedTable.lineCount', { count: row.original.lines.length })}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: t('cartOps.suspendedTable.colStatus'),
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.status === 'SUSPENDED'
                ? 'secondary'
                : row.original.status === 'EXPIRED'
                  ? 'destructive'
                  : 'outline'
            }
          >
            {t(`cartOps.suspendedTable.statusLabels.${row.original.status}`, {
              defaultValue: row.original.status,
            })}
          </Badge>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: t('cartOps.suspendedTable.colHeldAt'),
        cell: ({ row }) => (
          <div className="text-xs text-muted-foreground flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {new Date(row.original.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}
          </div>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-end">{t('cartOps.suspendedTable.colActions')}</div>,
        cell: ({ row }) => {
          const c = row.original;
          const busy = isBusyId === c.id;
          return (
            <div className="flex justify-end gap-2">
              {c.status === 'SUSPENDED' && (
                <Button
                  size="sm"
                  variant="default"
                  disabled={busy}
                  onClick={() => onResume(c)}
                  className="h-7 text-xs"
                >
                  <Play className="h-3 w-3 me-1" />
                  {t('cartOps.suspendedTable.resume')}
                </Button>
              )}
              {(c.status === 'SUSPENDED' || c.status === 'RESUMED') && onCancel && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => onCancel(c)}
                  className="h-7 text-xs text-destructive"
                >
                  <XCircle className="h-3 w-3 me-1" />
                  {t('cartOps.suspendedTable.voidHold')}
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [isBusyId, onCancel, onResume, t, isAr]
  );

  const table = useReactTable({
    data: carts,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="rounded-md border">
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
          {table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                {t('cartOps.suspendedTable.empty')}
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

