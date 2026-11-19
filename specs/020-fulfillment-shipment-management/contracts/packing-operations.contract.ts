/**
 * Multi-Package Packing Operations Interface Contracts & Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 */

import { z } from 'zod';

export const PackageTypeEnum = z.enum(['BOX', 'PALLET', 'ENVELOPE', 'CRATE', 'CUSTOM']);

export const PackItemInputSchema = z.object({
  fulfillmentLineId: z.string().min(1),
  packedQuantity: z.number().positive('Packed quantity must be positive'),
});

export const CreatePackageSchema = z.object({
  companyId: z.string().min(1),
  fulfillmentId: z.string().min(1),
  packageType: PackageTypeEnum.default('BOX'),
  grossWeightKg: z.number().positive().optional(),
  netWeightKg: z.number().positive().optional(),
  lengthCm: z.number().positive().optional(),
  widthCm: z.number().positive().optional(),
  heightCm: z.number().positive().optional(),
  items: z.array(PackItemInputSchema).min(1, 'Cannot create an empty package'),
  notes: z.string().optional(),
});

export const UpdatePackageDimensionsSchema = z.object({
  companyId: z.string().min(1),
  packageId: z.string().min(1),
  grossWeightKg: z.number().positive().optional(),
  netWeightKg: z.number().positive().optional(),
  lengthCm: z.number().positive().optional(),
  widthCm: z.number().positive().optional(),
  heightCm: z.number().positive().optional(),
  notes: z.string().optional(),
});

export const CompletePackingSchema = z.object({
  companyId: z.string().min(1),
  fulfillmentId: z.string().min(1),
  sealPackages: z.boolean().default(true),
});

export type CreatePackageRequest = z.infer<typeof CreatePackageSchema>;
export type UpdatePackageDimensionsRequest = z.infer<typeof UpdatePackageDimensionsSchema>;
export type CompletePackingRequest = z.infer<typeof CompletePackingSchema>;

export interface PackageDTO {
  id: string;
  packageNumber: string;
  packageBarcode: string;
  packageType: z.infer<typeof PackageTypeEnum>;
  grossWeightKg?: number;
  netWeightKg?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  isLocked: boolean;
  packedByEmployeeName?: string;
  packedAt: string;
  items: Array<{
    id: string;
    fulfillmentLineId: string;
    productName: string;
    sku: string;
    packedQuantity: number;
    unitOfMeasureName: string;
  }>;
}
