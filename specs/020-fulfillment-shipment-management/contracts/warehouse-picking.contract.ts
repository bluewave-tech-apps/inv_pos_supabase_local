/**
 * Warehouse Picking Operations Interface Contracts & Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 */

import { z } from 'zod';

export const PickingTaskStatusEnum = z.enum(['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']);

export const CreatePickingTaskSchema = z.object({
  companyId: z.string().min(1),
  fulfillmentId: z.string().min(1),
  assignedToEmployeeId: z.string().optional(),
  notes: z.string().optional(),
});

export const AssignPickingTaskSchema = z.object({
  companyId: z.string().min(1),
  pickingTaskId: z.string().min(1),
  assignedToEmployeeId: z.string().min(1, 'Assignee employee ID is required'),
});

export const PickItemConfirmationSchema = z.object({
  pickingTaskItemId: z.string().min(1),
  pickedQuantity: z.number().min(0),
  shortageQuantity: z.number().min(0).default(0),
  damagedQuantity: z.number().min(0).default(0),
  batchId: z.string().optional(),
  serialNumbers: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

export const ConfirmPickingTaskSchema = z.object({
  companyId: z.string().min(1),
  pickingTaskId: z.string().min(1),
  items: z.array(PickItemConfirmationSchema).min(1, 'At least one item must be confirmed'),
  notes: z.string().optional(),
});

export type CreatePickingTaskRequest = z.infer<typeof CreatePickingTaskSchema>;
export type AssignPickingTaskRequest = z.infer<typeof AssignPickingTaskSchema>;
export type ConfirmPickingTaskRequest = z.infer<typeof ConfirmPickingTaskSchema>;
export type PickItemConfirmation = z.infer<typeof PickItemConfirmationSchema>;

export interface PickingTaskDTO {
  id: string;
  taskNumber: string;
  fulfillmentId: string;
  fulfillmentNumber: string;
  warehouseId: string;
  warehouseName: string;
  status: z.infer<typeof PickingTaskStatusEnum>;
  assignedToEmployeeId?: string;
  assignedToEmployeeName?: string;
  startedAt?: string;
  completedAt?: string;
  items: Array<{
    id: string;
    inventoryItemId: string;
    productName: string;
    sku: string;
    locationCode?: string;
    requestedQuantity: number;
    pickedQuantity: number;
    shortageQuantity: number;
    damagedQuantity: number;
    batchNumber?: string;
    serialsCount: number;
  }>;
}
