/**
 * Warehouse Picking Route View
 * Feature: 020-fulfillment-shipment-management
 * @module routes/fulfillment/picking
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listPickingTasksFn,
  getPickingTaskByIdFn,
  startPickingFn,
  confirmPickingTaskFn,
} from '@/modules/fulfillment/api/fulfillment-picking.server';
import {
  PickingTasksTable,
  type PickingTaskRow,
} from '@/modules/fulfillment/components/picking/PickingTasksTable';
import { PickingExecutionModal } from '@/modules/fulfillment/components/picking/PickingExecutionModal';
import type { PickingTaskDTO } from '@/modules/fulfillment/types/fulfillment.types';

export const Route = createFileRoute('/fulfillment/picking')({
  component: PickingOperationsPage,
});

function PickingOperationsPage() {
  const queryClient = useQueryClient();
  const [activeTask, setActiveTask] = useState<PickingTaskDTO | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const companyId = '1';

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['picking-tasks', companyId],
    queryFn: () => listPickingTasksFn({ data: { companyId } }),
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
      setIsModalOpen(false);
      setActiveTask(null);
      queryClient.invalidateQueries({ queryKey: ['picking-tasks'] });
    },
  });

  const handleExecutePicking = async (taskRow: PickingTaskRow) => {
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
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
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
