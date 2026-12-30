/**
 * Fulfillment Allocation Management Route
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/allocation
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute, Link } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { translateFulfillmentEnum } from '@/modules/fulfillment/utils/fulfillment-i18n';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listFulfillmentsFn,
  approveCrossBranchFn,
  cancelFulfillmentFn,
} from '@/modules/fulfillment/api/fulfillment-allocation.server';
import { createPickingTaskFn } from '@/modules/fulfillment/api/fulfillment-picking.server';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CrossBranchApprovalDialog } from '@/modules/fulfillment/components/allocation/CrossBranchApprovalDialog';
import { Search, Warehouse, XCircle, AlertTriangle, ClipboardList } from 'lucide-react';
import { toast } from 'sonner';

export const Route = createFileRoute('/fulfillment/allocation')({
  component: FulfillmentAllocationPage,
  errorComponent: FulfillmentErrorBoundary,
});

function FulfillmentAllocationPage() {
  const { t } = useTranslation('fulfillment');
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [approvalDialogTarget, setApprovalDialogTarget] = useState<{
    id: string;
    number: string;
    branchName?: string;
    warehouseName?: string;
  } | null>(null);

  const companyId = '1';

  const { data: fulfillments = [], isLoading } = useQuery({
    queryKey: ['fulfillments-allocation', companyId],
    queryFn: () => listFulfillmentsFn({ data: { companyId } }),
  });

  const approveMutation = useMutation({
    mutationFn: async ({ fulfillmentId, reason }: { fulfillmentId: string; reason: string }) => {
      return await approveCrossBranchFn({
        data: {
          data: {
            companyId,
            fulfillmentId,
            reason,
          },
        },
      });
    },
    onSuccess: () => {
      setApprovalDialogTarget(null);
      toast.success(t('pages.allocation.toasts.crossBranchAuthorized'));
      queryClient.invalidateQueries({ queryKey: ['fulfillments-allocation'] });
      queryClient.invalidateQueries({ queryKey: ['awaiting-fulfillment'] });
      queryClient.invalidateQueries({ queryKey: ['sales-order-detail'] });
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : t('pages.allocation.toasts.crossBranchError')
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async ({ fulfillmentId }: { fulfillmentId: string }) => {
      return await cancelFulfillmentFn({
        data: {
          data: {
            companyId,
            fulfillmentId,
            reason: t('pages.allocation.cancelReason'),
          },
        },
      });
    },
    onSuccess: (res) => {
      toast.success(
        t('pages.allocation.toasts.cancelled', {
          fulfillmentNumber: res.fulfillmentNumber,
        })
      );
      queryClient.invalidateQueries({ queryKey: ['fulfillments-allocation'] });
      queryClient.invalidateQueries({ queryKey: ['awaiting-fulfillment'] });
      queryClient.invalidateQueries({ queryKey: ['sales-order-detail'] });
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : t('pages.allocation.toasts.cancelError')
      );
    },
  });

  const createPickingMutation = useMutation({
    mutationFn: (fulfillmentId: string) =>
      createPickingTaskFn({
        data: {
          data: {
            companyId,
            fulfillmentId,
          },
        },
      }),
    onSuccess: (task) => {
      toast.success(
        t('pages.allocation.toasts.pickingCreated', { taskNumber: task.taskNumber })
      );
      queryClient.invalidateQueries({ queryKey: ['fulfillments-allocation'] });
      queryClient.invalidateQueries({ queryKey: ['picking-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-picking-ready'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : t('pages.allocation.toasts.pickingCreateError')
      );
    },
  });

  const filtered = fulfillments.filter(
    (f) =>
      f.fulfillmentNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.salesOrderNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.warehouseName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="container mx-auto p-6 space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <CardTitle className="text-xl font-bold flex items-center gap-2">
                <Warehouse className="h-5 w-5 text-primary" />
                {t('pages.allocation.title')}
              </CardTitle>
              <CardDescription>
                {t('pages.allocation.subtitle')}
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('pages.allocation.searchPlaceholder')}
                className="ps-8"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-12 text-center text-muted-foreground">
              {t('pages.allocation.loading')}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              {t('pages.allocation.empty')}
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('pages.allocation.columns.fulfillmentNo')}</TableHead>
                    <TableHead>{t('pages.allocation.columns.salesOrder')}</TableHead>
                    <TableHead>{t('pages.allocation.columns.warehouse')}</TableHead>
                    <TableHead>{t('pages.allocation.columns.branch')}</TableHead>
                    <TableHead>{t('pages.allocation.columns.priority')}</TableHead>
                    <TableHead>{t('pages.allocation.columns.status')}</TableHead>
                    <TableHead className="text-end">{t('pages.allocation.columns.actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-semibold text-primary" dir="ltr">
                        <Link
                          to="/fulfillment/orders/$fulfillmentId"
                          params={{ fulfillmentId: f.id }}
                          className="hover:underline"
                        >
                          {f.fulfillmentNumber}
                        </Link>
                      </TableCell>
                      <TableCell dir="ltr">{f.salesOrderNumber}</TableCell>
                      <TableCell>{f.warehouseName}</TableCell>
                      <TableCell>{f.branchName}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            f.priority === 'URGENT'
                              ? 'destructive'
                              : f.priority === 'HIGH'
                                ? 'default'
                                : 'outline'
                          }
                        >
                          {translateFulfillmentEnum(t, 'priorities', f.priority)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            f.status === 'RESERVED'
                              ? 'default'
                              : f.status === 'CANCELLED'
                                ? 'secondary'
                                : 'outline'
                          }
                        >
                          {translateFulfillmentEnum(t, 'statuses', f.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <div className="flex items-center justify-end gap-2">
                          {f.status === 'PENDING_ALLOCATION' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1 text-amber-600 border-amber-300 hover:bg-amber-50"
                              onClick={() =>
                                setApprovalDialogTarget({
                                  id: f.id,
                                  number: f.fulfillmentNumber,
                                  branchName: f.branchName,
                                  warehouseName: f.warehouseName,
                                })
                              }
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {t('pages.allocation.authorizeBtn')}
                            </Button>
                          )}
                          {(f.status === 'RESERVED' ||
                            f.status === 'ALLOCATED' ||
                            f.status === 'PARTIALLY_FULFILLED') && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              disabled={createPickingMutation.isPending}
                              onClick={() => createPickingMutation.mutate(f.id)}
                            >
                              <ClipboardList className="h-3.5 w-3.5" />
                              {t('pages.allocation.createPickTaskBtn')}
                            </Button>
                          )}
                          {f.status !== 'CANCELLED' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:bg-destructive/10"
                              onClick={() => cancelMutation.mutate({ fulfillmentId: f.id })}
                            >
                              <XCircle className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {approvalDialogTarget && (
        <CrossBranchApprovalDialog
          isOpen={!!approvalDialogTarget}
          fulfillmentNumber={approvalDialogTarget.number}
          sourceBranchName={approvalDialogTarget.branchName}
          targetWarehouseName={approvalDialogTarget.warehouseName}
          isSubmitting={approveMutation.isPending}
          onClose={() => setApprovalDialogTarget(null)}
          onApprove={async (reason) => {
            await approveMutation.mutateAsync({
              fulfillmentId: approvalDialogTarget.id,
              reason,
            });
          }}
        />
      )}
    </div>
  );
}
