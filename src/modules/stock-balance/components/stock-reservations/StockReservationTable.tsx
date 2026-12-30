/**
 * Stock Reservations Table Component
 * Feature: 007-stock-balance-engine (US4 / T032)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Bookmark, Clock, Eye, Send, Undo2 } from 'lucide-react';
import { formatLocaleDate, formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format';

export function ReservationStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const label = t(`stockBalance.reservations.statuses.${status}`, status);
  switch (status) {
    case 'ACTIVE':
      return <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">{label}</Badge>;
    case 'PARTIALLY_FULFILLED':
      return <Badge className="bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">{label}</Badge>;
    case 'FULFILLED':
      return <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">{label}</Badge>;
    case 'PARTIALLY_RELEASED':
      return <Badge className="bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300">{label}</Badge>;
    case 'RELEASED':
      return <Badge className="bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300">{label}</Badge>;
    case 'EXPIRED':
      return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">{label}</Badge>;
    case 'CANCELLED':
      return <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">{label}</Badge>;
    default:
      return <Badge variant="outline">{label}</Badge>;
  }
}

export interface ReservationRowData {
  id: string;
  reservationNumber: string;
  referenceType: string;
  referenceId?: string | null;
  status: string;
  expiresAt: string;
  notes?: string | null;
  createdByEmployeeName?: string | null;
  createdAt: string;
  linesCount: number;
  lines?: Array<{
    id: string;
    inventoryItemId: string;
    inventoryCode: string;
    warehouseName: string;
    quantityRequested: string;
    quantityReserved: string;
    quantityFulfilled: string;
    quantityReleased: string;
  }>;
}

interface StockReservationTableProps {
  reservations: ReservationRowData[];
  isLoading?: boolean;
  onView?: (reservation: ReservationRowData) => void;
  onFulfill?: (reservation: ReservationRowData) => void;
  onRelease?: (reservation: ReservationRowData) => void;
}

export function StockReservationTable({
  reservations,
  isLoading,
  onView,
  onFulfill,
  onRelease,
}: StockReservationTableProps) {
  const { t, i18n } = useTranslation();

  return (
    <div className="border rounded-lg overflow-hidden bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('stockBalance.reservations.table.reservationNumber', 'Reservation #')}</TableHead>
            <TableHead>{t('stockBalance.reservations.table.reference', 'Reference')}</TableHead>
            <TableHead>{t('stockBalance.reservations.table.status', 'Status')}</TableHead>
            <TableHead>{t('stockBalance.reservations.table.lines', 'Lines')}</TableHead>
            <TableHead>{t('stockBalance.reservations.table.expiresAt', 'Expires At')}</TableHead>
            <TableHead>{t('stockBalance.reservations.table.createdAt', 'Created At')}</TableHead>
            <TableHead className="text-end">{t('stockBalance.reservations.table.actions', 'Actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                <div className="flex items-center justify-center gap-2">
                  <Clock className="w-4 h-4 animate-spin text-primary" />
                  {t('stockBalance.reservations.table.loading', 'Loading stock reservations...')}
                </div>
              </TableCell>
            </TableRow>
          ) : reservations.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                <div className="flex flex-col items-center justify-center gap-1">
                  <Bookmark className="w-6 h-6 text-muted-foreground/60" />
                  <p>{t('stockBalance.reservations.table.emptyTitle', 'No stock reservations found.')}</p>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            reservations.map((res) => {
              const isWorkflowManaged =
                res.referenceType === 'SALES_ORDER' || res.referenceType === 'FULFILLMENT';
              const canFulfill =
                !isWorkflowManaged &&
                (res.status === 'ACTIVE' || res.status === 'PARTIALLY_FULFILLED');
              const canRelease = res.status === 'ACTIVE' || res.status === 'PARTIALLY_FULFILLED';

              return (
                <TableRow key={res.id} className="hover:bg-muted/30">
                  <TableCell className="font-mono font-medium text-xs">
                    <button
                      type="button"
                      onClick={() => onView?.(res)}
                      className="text-start font-mono font-medium text-xs text-primary hover:underline cursor-pointer"
                    >
                      {res.reservationNumber}
                    </button>
                  </TableCell>
                  <TableCell className="text-xs">
                    <span className="font-semibold">
                      {t(`stockBalance.referenceTypes.${res.referenceType}`, res.referenceType)}
                    </span>
                    {res.referenceId && (
                      <span className="text-muted-foreground ms-1">({res.referenceId})</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <ReservationStatusBadge status={res.status} />
                  </TableCell>
                  <TableCell className="text-xs">
                    {formatLocaleNumber(res.linesCount, i18n.language)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatLocaleDateTime(res.expiresAt, i18n.language)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatLocaleDate(res.createdAt, i18n.language)}
                  </TableCell>
                  <TableCell className="text-end">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onView?.(res)}
                      >
                        <Eye className="w-3.5 h-3.5 me-1" />
                        {t('stockBalance.reservations.table.viewTooltip', 'View')}
                      </Button>
                      {canFulfill && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                          onClick={() => onFulfill?.(res)}
                        >
                          <Send className="w-3.5 h-3.5 me-1" />
                          {t('stockBalance.reservations.table.fulfillTooltip', 'Fulfill')}
                        </Button>
                      )}
                      {canRelease && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-muted-foreground hover:text-rose-600"
                          onClick={() => onRelease?.(res)}
                        >
                          <Undo2 className="w-3.5 h-3.5 me-1" />
                          {t('stockBalance.reservations.table.releaseTooltip', 'Release')}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}

