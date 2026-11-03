/**
 * Warehouse Service Branches Zod Validation Schemas
 * Feature: 005-store-warehouse-assignment
 */

import { z } from 'zod'

export const RequestWarehouseServiceSchema = z.object({
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  branchId: z.string().min(1, 'Branch ID is required'),
})

export const ReviewWarehouseServiceSchema = z.object({
  serviceId: z.string().uuid('Valid service authorization ID required'),
  action: z.enum(['APPROVE', 'REJECT']),
  rejectionReason: z.string().max(500).optional(),
})

