/**
 * Warehouse Picking Operations Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/schemas/warehouse-picking.schema
 */

import { z } from 'zod';

export const PickingTaskStatusEnum = z.enum([
  'PENDING',
  'ASSIGNED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
]);

export const CreatePickingTaskSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  assignedToEmployeeId: z.string().optional(),
  notes: z.string().optional(),
});

export const AssignPickingTaskSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  pickingTaskId: z.string().min(1, 'Picking Task ID is required'),
  assignedToEmployeeId: z.string().min(1, 'Assignee Employee ID is required'),
});

export const PickItemConfirmationSchema = z.object({
  pickingTaskItemId: z.string().min(1, 'Picking task item ID is required'),
  pickedQuantity: z.number().min(0, 'Picked quantity cannot be negative'),
  shortageQuantity: z.number().min(0).default(0),
  damagedQuantity: z.number().min(0).default(0),
  locationId: z.string().optional(),
  batchId: z.string().optional(),
  serialNumbers: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

export const ConfirmPickingTaskSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  pickingTaskId: z.string().min(1, 'Picking Task ID is required'),
  items: z.array(PickItemConfirmationSchema).min(1, 'At least one item must be confirmed'),
  notes: z.string().optional(),
});

export const RecordShortageSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  pickingTaskId: z.string().min(1, 'Picking Task ID is required'),
  pickingTaskItemId: z.string().min(1, 'Picking task item ID is required'),
  shortageQuantity: z.number().positive('Shortage quantity must be positive'),
  reason: z.string().min(5, 'Shortage reason must be at least 5 characters'),
});

export const RecordDamagedStockSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  pickingTaskId: z.string().min(1, 'Picking Task ID is required'),
  pickingTaskItemId: z.string().min(1, 'Picking task item ID is required'),
  damagedQuantity: z.number().positive('Damaged quantity must be positive'),
  defectDescription: z.string().min(5, 'Defect description must be at least 5 characters'),
  locationId: z.string().optional(),
  batchId: z.string().optional(),
});

export type CreatePickingTaskRequest = z.infer<typeof CreatePickingTaskSchema>;
export type AssignPickingTaskRequest = z.infer<typeof AssignPickingTaskSchema>;
export type ConfirmPickingTaskRequest = z.infer<typeof ConfirmPickingTaskSchema>;
export type PickItemConfirmation = z.infer<typeof PickItemConfirmationSchema>;
export type RecordShortageRequest = z.infer<typeof RecordShortageSchema>;
export type RecordDamagedStockRequest = z.infer<typeof RecordDamagedStockSchema>;
