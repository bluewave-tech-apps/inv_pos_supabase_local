import { z } from "zod";

export const createWarehouseSchema = z.object({
  branchId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => BigInt(v)),
  warehouseTypeId: z.number().int().positive(),
  warehouseStatusId: z.number().int().positive(),
  warehouseCode: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(/^[A-Z0-9_-]+$/, "Warehouse code must be alphanumeric"),
  name: z.string().trim().min(2).max(150),
  description: z.string().optional().nullable(),
  allowNegativeStock: z.boolean().default(false),
  isCentral: z.boolean().default(false),
});

export const updateWarehouseSchema = z.object({
  warehouseId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => BigInt(v)),
  branchId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => BigInt(v)),
  warehouseTypeId: z.number().int().positive(),
  warehouseStatusId: z.number().int().positive(),
  warehouseCode: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(/^[A-Z0-9_-]+$/, "Warehouse code must be alphanumeric"),
  name: z.string().trim().min(2).max(150),
  description: z.string().optional().nullable(),
  allowNegativeStock: z.boolean().default(false),
  isCentral: z.boolean().default(false),
});

export const warehouseIdSchema = z.object({
  warehouseId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => BigInt(v)),
});

export const softDeleteWarehouseSchema = z.object({
  warehouseId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => BigInt(v)),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const updateWarehouseStatusSchema = z.object({
  warehouseId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => BigInt(v)),
  warehouseStatusId: z.number().int().positive(),
});

export const createWarehouseZoneSchema = z.object({
  warehouseId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => BigInt(v)),
  zoneTypeId: z.number().int().positive(),
  code: z
    .string()
    .min(1)
    .max(30)
    .regex(/^[A-Z0-9_-]+$/),
  name: z.string().min(2).max(100),
  description: z.string().optional().nullable(),
  isActive: z.boolean().default(true),
});

export const createWarehouseLocationSchema = z.object({
  warehouseId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => BigInt(v)),
  zoneId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => BigInt(v))
    .optional()
    .nullable(),
  parentLocationId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => BigInt(v))
    .optional()
    .nullable(),
  locationTypeId: z.number().int().positive(),
  locationCode: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[A-Z0-9_-]+$/),
  name: z.string().max(150).optional().nullable(),
  maxWeight: z.number().nonnegative().optional().nullable(),
  maxVolume: z.number().nonnegative().optional().nullable(),
  isActive: z.boolean().default(true),
});

export const configureStorageConditionSchema = z
  .object({
    warehouseId: z
      .union([z.string(), z.bigint(), z.number()])
      .transform((v) => BigInt(v)),
    storageConditionId: z.number().int().positive(),
    minTemperature: z.number().min(-100).max(150).optional().nullable(),
    maxTemperature: z.number().min(-100).max(150).optional().nullable(),
    minHumidity: z.number().min(0).max(100).optional().nullable(),
    maxHumidity: z.number().min(0).max(100).optional().nullable(),
    notes: z.string().optional().nullable(),
  })
  .refine(
    (data) => {
      if (data.minTemperature != null && data.maxTemperature != null) {
        return data.minTemperature <= data.maxTemperature;
      }
      return true;
    },
    {
      message: "Minimum temperature cannot exceed maximum temperature",
      path: ["minTemperature"],
    },
  )
  .refine(
    (data) => {
      if (data.minHumidity != null && data.maxHumidity != null) {
        return data.minHumidity <= data.maxHumidity;
      }
      return true;
    },
    {
      message: "Minimum humidity cannot exceed maximum humidity",
      path: ["minHumidity"],
    },
  );

export type CreateWarehouseInput = {
  branchId: bigint;
  warehouseTypeId: number;
  warehouseStatusId: number;
  warehouseCode: string;
  name: string;
  description?: string | null;
  allowNegativeStock?: boolean;
  isCentral?: boolean;
};

export type UpdateWarehouseInput = {
  warehouseId: bigint;
  branchId: bigint;
  warehouseTypeId: number;
  warehouseStatusId: number;
  warehouseCode: string;
  name: string;
  description?: string | null;
  allowNegativeStock?: boolean;
  isCentral?: boolean;
};

export type SoftDeleteWarehouseInput = {
  warehouseId: bigint;
  reason?: string | null;
};

export type UpdateWarehouseStatusInput = {
  warehouseId: bigint;
  warehouseStatusId: number;
};

export type CreateWarehouseZoneInput = {
  warehouseId: bigint;
  zoneTypeId: number;
  code: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
};

export type CreateWarehouseLocationInput = {
  warehouseId: bigint;
  locationTypeId: number;
  locationCode: string;
  zoneId?: bigint | null;
  parentLocationId?: bigint | null;
  name?: string | null;
  maxWeight?: number | null;
  maxVolume?: number | null;
  isActive?: boolean;
};

export type ConfigureStorageConditionInput = z.infer<
  typeof configureStorageConditionSchema
>;
