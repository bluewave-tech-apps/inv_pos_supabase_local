/**
 * Supplier Tiered Price Schedules Table Component
 * Feature: 009-supplier-management (US5: T048)
 * @module modules/suppliers/components/profile/PriceBreaksTable
 */

import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { CheckCircle2, XCircle, Tag, Calendar, ShieldCheck } from 'lucide-react';
import { approvePriceScheduleServerFn } from '../../api/supplier-pricing.api';
import type { SupplierProductPriceDTO } from '../../types/supplier.types';

interface PriceBreaksTableProps {
  supplierId: string;
  schedules: Array<
    SupplierProductPriceDTO & {
      productName: string;
      productSku: string;
      supplierSku: string | null;
    }
  >;
}

export const PriceBreaksTable: React.FC<PriceBreaksTableProps> = ({
  supplierId,
  schedules,
}) => {
  const queryClient = useQueryClient();

  const approvalMutation = useMutation({
    mutationFn: async ({
      priceScheduleId,
      decision,
    }: {
      priceScheduleId: string;
      decision: 'APPROVED' | 'REJECTED';
    }) => {
      return await approvePriceScheduleServerFn({
        data: { priceScheduleId, decision },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-pricing-schedules', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-products', supplierId] });
    },
    onError: (err: any) => {
      alert(err.message || 'Failed to update price schedule approval decision');
    },
  });

  if (schedules.length === 0) {
    return (
      <div className="text-center py-10 border border-dashed rounded-lg bg-muted/20 text-muted-foreground text-xs">
        No price schedules found. Negotiate and create effective-dated tiered price agreements above.
      </div>
    );
  }

  const formatDate = (iso: string | null) => {
    if (!iso) return 'Open-Ended';
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="rounded-lg border border-border/80 overflow-hidden">
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow>
            <TableHead className="text-xs">Product & Code</TableHead>
            <TableHead className="text-xs">Effective Period</TableHead>
            <TableHead className="text-xs">Volume Price Tiers</TableHead>
            <TableHead className="text-xs">Status & Approver</TableHead>
            <TableHead className="text-xs text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {schedules.map((schedule) => {
            const isApproved = schedule.status === 'APPROVED';
            const isPending = schedule.status === 'DRAFT' || schedule.status === 'PENDING_APPROVAL';

            return (
              <TableRow key={schedule.id} className="text-xs">
                {/* Product Name */}
                <TableCell>
                  <div className="font-semibold text-foreground">{schedule.productName}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">
                    SKU: {schedule.productSku}
                    {schedule.supplierSku ? ` • Vendor SKU: ${schedule.supplierSku}` : ''}
                  </div>
                </TableCell>

                {/* Date Range */}
                <TableCell>
                  <div className="flex items-center gap-1.5 text-foreground font-medium">
                    <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>
                      {formatDate(schedule.effectiveFrom)} - {formatDate(schedule.effectiveTo)}
                    </span>
                  </div>
                </TableCell>

                {/* Tier Breaks */}
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    {schedule.priceBreaks.map((b) => (
                      <span
                        key={b.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted/70 text-foreground font-mono text-[11px]"
                      >
                        <span className="text-muted-foreground font-sans">
                          {parseFloat(b.minQuantity)}
                          {b.maxQuantity ? ` - ${parseFloat(b.maxQuantity)}` : '+'} units:
                        </span>
                        <span className="font-bold text-primary">
                          {parseFloat(b.unitPrice).toFixed(2)} {schedule.currencyCode}
                        </span>
                      </span>
                    ))}
                  </div>
                </TableCell>

                {/* Status & Approver */}
                <TableCell>
                  <div className="flex items-center gap-1.5">
                    {isApproved ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        Approved
                      </span>
                    ) : schedule.status === 'REJECTED' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                        <XCircle className="h-3 w-3" />
                        Rejected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
                        Draft / Pending
                      </span>
                    )}
                  </div>
                  {schedule.approvedByEmployeeName && (
                    <span className="text-[10px] text-muted-foreground block mt-0.5">
                      by {schedule.approvedByEmployeeName}
                    </span>
                  )}
                </TableCell>

                {/* Approval Actions */}
                <TableCell className="text-right">
                  {isPending && (
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          approvalMutation.mutate({
                            priceScheduleId: schedule.id,
                            decision: 'APPROVED',
                          })
                        }
                        disabled={approvalMutation.isPending}
                        className="h-7 w-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                        title="Approve Price Schedule"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          approvalMutation.mutate({
                            priceScheduleId: schedule.id,
                            decision: 'REJECTED',
                          })
                        }
                        disabled={approvalMutation.isPending}
                        className="h-7 w-7 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                        title="Reject Price Schedule"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};

