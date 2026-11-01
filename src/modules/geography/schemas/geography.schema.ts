import { z } from 'zod'

export const createCountrySchema = z.object({
  iso2: z.string().length(2).regex(/^[A-Z]{2}$/, 'Must be 2 uppercase ISO letters'),
  iso3: z.string().length(3).regex(/^[A-Z]{3}$/, 'Must be 3 uppercase ISO letters'),
  name: z.string().min(2).max(100),
  phoneCode: z.string().max(10).optional().nullable(),
  isActive: z.boolean().default(true),
})

export const createRegionSchema = z.object({
  countryId: z.number().int().positive(),
  parentRegionId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)).optional().nullable(),
  code: z.string().min(1).max(30).regex(/^[A-Z0-9_-]+$/),
  name: z.string().min(2).max(120),
  regionType: z.string().min(2).max(30),
  isActive: z.boolean().default(true),
})

export const createAddressSchema = z.object({
  countryId: z.number().int().positive(),
  regionId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)).optional().nullable(),
  cityName: z.string().max(100).optional().nullable(),
  district: z.string().max(100).optional().nullable(),
  street: z.string().max(200).optional().nullable(),
  buildingNumber: z.string().max(50).optional().nullable(),
  floorNumber: z.string().max(30).optional().nullable(),
  apartmentNumber: z.string().max(30).optional().nullable(),
  postalCode: z.string().max(20).optional().nullable(),
  latitude: z.number().min(-90.0).max(90.0).optional().nullable(),
  longitude: z.number().min(-180.0).max(180.0).optional().nullable(),
  additionalInformation: z.string().optional().nullable(),
})

export const assignEntityAddressSchema = z.object({
  entityId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  addressId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  addressTypeId: z.number().int().positive(),
  isPrimary: z.boolean().default(false),
})

export type CreateCountryInput = z.infer<typeof createCountrySchema>
export type CreateRegionInput = z.infer<typeof createRegionSchema>
export type CreateAddressInput = z.infer<typeof createAddressSchema>
export type AssignEntityAddressInput = z.infer<typeof assignEntityAddressSchema>

