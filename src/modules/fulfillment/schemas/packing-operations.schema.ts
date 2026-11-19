/**
 * Multi-Package Packing Operations Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/schemas/packing-operations.schema
 */

import { z } from 'zod';

export const PackageTypeEnum = z.enum(['BOX', 'PALLET', 'ENVELOPE', 'CRATE', 'CUSTOM']);

export const PackItemInputSchema = z.object({
  fulfillmentLineId: z.string().min(1, 'Fulfillment Line ID is required'),
  packedQuantity: z.number().positive('Packed quantity must be positive'),
});

export const CreatePackageSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  packageType: PackageTypeEnum.default('BOX'),
  grossWeightKg: z.number().positive('Gross weight must be positive').optional(),
  netWeightKg: z.number().positive('Net weight must be positive').optional(),
  lengthCm: z.number().positive('Length must be positive').optional(),
  widthCm: z.number().positive('Width must be positive').optional(),
  heightCm: z.number().positive('Height must be positive').optional(),
  items: z.array(PackItemInputSchema).min(1, 'Cannot create an empty package'),
  notes: z.string().optional(),
});

export const UpdatePackageDimensionsSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  packageId: z.string().min(1, 'Package ID is required'),
  grossWeightKg: z.number().positive().optional(),
  netWeightKg: z.number().positive().optional(),
  lengthCm: z.number().positive().optional(),
  widthCm: z.number().positive().optional(),
  heightCm: z.number().positive().optional(),
  notes: z.string().optional(),
});

export const CompletePackingSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  sealPackages: z.boolean().default(true),
});

export type CreatePackageRequest = z.infer<typeof CreatePackageSchema>;
export type UpdatePackageDimensionsRequest = z.infer<typeof UpdatePackageDimensionsSchema>;
export type CompletePackingRequest = z.infer<typeof CompletePackingSchema>;
export type PackItemInput = z.infer<typeof PackItemInputSchema>;
