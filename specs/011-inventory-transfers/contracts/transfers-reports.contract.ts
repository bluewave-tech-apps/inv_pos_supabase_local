/**
 * Transfers Reports & Analytics Contract & Schemas
 * Feature: 011-inventory-transfers
 */

import { z } from 'zod';

export const InTransitAgingQuerySchema = z.object({
  companyId: z.string().min(1),
  sourceWarehouseId: z.string().optional(),
  destinationWarehouseId: z.string().optional(),
  carrierName: z.string().optional(),
  minHoursInTransit: z.number().int().min(0).default(0),
  exceedingSlaOnly: z.boolean().default(false),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});
export type InTransitAgingQuery = z.infer<typeof InTransitAgingQuerySchema>;

export const InTransitItemReportSchema = z.object({
  dispatchId: z.string(),
  dispatchNumber: z.string(),
  transferId: z.string(),
  transferNumber: z.string(),
  sourceWarehouseName: z.string(),
  destinationWarehouseName: z.string(),
  carrierName: z.string().nullable(),
  driverName: z.string().nullable(),
  vehiclePlateNumber: z.string().nullable(),
  trackingNumber: z.string().nullable(),
  dispatchedAt: z.string(),
  hoursInTransit: z.number(),
  isOverdue: z.boolean(),
  totalDispatchedQuantity: z.string(),
  totalTransitQuantity: z.string(),
  totalValuation: z.string().optional(),
});
export type InTransitItemReport = z.infer<typeof InTransitItemReportSchema>;

export const WarehouseMovementSummaryQuerySchema = z.object({
  companyId: z.string().min(1),
  warehouseId: z.string().optional(),
  fromDate: z.string(),
  toDate: z.string(),
});
export type WarehouseMovementSummaryQuery = z.infer<typeof WarehouseMovementSummaryQuerySchema>;

