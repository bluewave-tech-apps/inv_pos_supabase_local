/**
 * Warehouse Picking Route View
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/picking
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute, Link } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { translateFulfillmentEnum } from '@/modules/fulfillment/utils/fulfillment-i18n';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listPickingTasksFn,
  getPickingTaskByIdFn,
  startPickingFn,
  confirmPickingTaskFn,
  createPickingTaskFn,
} from '@/modules/fulfillment/api/fulfillment-picking.server';
import { listFulfillmentsFn } from '@/modules/fulfillment/api/fulfillment-allocation.server';
import {
  PickingTasksTable,
  type PickingTaskRow,
} from '@/modules/fulfillment/components/picking/PickingTasksTable';
import { PickingExecutionModal } from '@/modules/fulfillment/components/picking/PickingExecutionModal';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ClipboardPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { PickingTaskDTO } from '@/modules/fulfillment/types/fulfillment.types';

export const Route = createFileRoute('/fulfillment/picking')({
  component: PickingOperationsPage,
  errorComponent: FulfillmentErrorBoundary,
});

function PickingOperationsPage() {
  const { t } = useTranslation('fulfillment');
  const queryClient = useQueryClient();
  const [activeTask, setActiveTask] = useState<PickingTaskDTO | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const companyId = '1';

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['picking-tasks', companyId],
    queryFn: () => listPickingTasksFn({ data: { companyId } }),
  });

  const { data: fulfillments = [] } = useQuery({
    queryKey: ['fulfillments-picking-ready', companyId],
    queryFn: () => listFulfillmentsFn({ data: { companyId } }),
  });

  const readyForPicking = fulfillments.filter(
    (f) =>
      f.status === 'RESERVED' ||
      f.status === 'ALLOCATED' ||
      f.status === 'PARTIALLY_FULFILLED'
  );

  const createTaskMutation = useMutation({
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
        t('pages.picking.toasts.taskCreated', { taskNumber: task.taskNumber })
      );
      queryClient.invalidateQueries({ queryKey: ['picking-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-picking-ready'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-allocation'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : t('pages.picking.toasts.taskCreateError')
      );
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async (items: any) => {
      if (!activeTask) return;
      return await confirmPickingTaskFn({
        data: {
          data: {
            companyId,
            pickingTaskId: activeTask.id,
            items,
          },
        },
      });
    },
    onSuccess: () => {
      toast.success(t('pages.picking.toasts.pickingCompleted'));
      setIsModalOpen(false);
      setActiveTask(null);
      queryClient.invalidateQueries({ queryKey: ['picking-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-picking-ready'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-quality'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-packing'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : t('pages.picking.toasts.pickingConfirmError')
      );
    },
  });

  const handleExecutePicking = async (taskRow: PickingTaskRow) => {
    try {
      // 1. If pending/assigned, trigger startPicking
      if (taskRow.status === 'PENDING' || taskRow.status === 'ASSIGNED') {
        await startPickingFn({
          data: {
            taskId: taskRow.id,
            companyId,
          },
        });
      }

      // 2. Fetch full detail for the execution modal
      const fullTask = await getPickingTaskByIdFn({
        data: {
          id: taskRow.id,
          companyId,
        },
      });

      if (fullTask) {
        setActiveTask(fullTask as any);
        setIsModalOpen(true);
      }
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : t('pages.picking.toasts.taskOpenError')
      );
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {readyForPicking.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ClipboardPlus className="h-4 w-4 text-primary" />
              {t('pages.picking.readyTitle', { count: readyForPicking.length })}
            </CardTitle>
            <CardDescription>
              {t('pages.picking.readyDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('pages.picking.columns.fulfillmentNo')}</TableHead>
                    <TableHead>{t('pages.picking.columns.salesOrder')}</TableHead>
                    <TableHead>{t('pages.picking.columns.warehouse')}</TableHead>
                    <TableHead>{t('pages.picking.columns.status')}</TableHead>
                    <TableHead className="text-end">{t('pages.picking.columns.action')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {readyForPicking.map((f) => (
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
                      <TableCell className="font-mono text-xs" dir="ltr">
                        {f.salesOrderNumber}
                      </TableCell>
                      <TableCell>{f.warehouseName}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {translateFulfillmentEnum(t, 'statuses', f.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          size="sm"
                          className="gap-1.5"
                          disabled={createTaskMutation.isPending}
                          onClick={() => createTaskMutation.mutate(f.id)}
                        >
                          <ClipboardPlus className="h-3.5 w-3.5" />
                          {t('pages.picking.createPickingTask')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <PickingTasksTable
        tasks={tasks as any}
        isLoading={isLoading}
        onExecutePicking={handleExecutePicking}
      />

      <PickingExecutionModal
        isOpen={isModalOpen}
        task={activeTask}
        isSubmitting={confirmMutation.isPending}
        onClose={() => {
          setIsModalOpen(false);
          setActiveTask(null);
        }}
        onConfirmTask={async (items) => {
          await confirmMutation.mutateAsync(items);
        }}
      />
    </div>
  );
}
