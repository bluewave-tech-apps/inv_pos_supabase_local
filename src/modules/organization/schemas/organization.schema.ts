import { z } from 'zod'

export const upsertCompanySchema = z.object({
  code: z.string().min(2).max(30).regex(/^[A-Z0-9_-]+$/, 'Company code must be alphanumeric'),
  legalName: z.string().min(2).max(200),
  commercialName: z.string().max(200).optional().nullable(),
  taxNumber: z.string().max(100).optional().nullable(),
  registrationNumber: z.string().max(100).optional().nullable(),
  countryId: z.number().int().positive(),
  defaultCurrencyId: z.number().int().positive(),
  email: z.string().email().max(150).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  website: z.string().url().max(200).optional().nullable(),
  isActive: z.boolean().default(true),
})

export const createBranchSchema = z.object({
  companyId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  branchCode: z.string().min(2).max(30).regex(/^[A-Z0-9_-]+$/, 'Branch code must be alphanumeric'),
  name: z.string().min(2).max(150),
  branchTypeId: z.number().int().positive(),
  parentBranchId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)).optional().nullable(),
  managerEmployeeId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => (v ? BigInt(v) : null))
    .optional()
    .nullable(),
  email: z.string().email().max(150).optional().nullable().or(z.literal('')),
  phone: z.string().max(30).optional().nullable().or(z.literal('')),
  isActive: z.boolean().default(true),
})

export const updateBranchSchema = z.object({
  id: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  companyId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  branchCode: z.string().min(2).max(30).regex(/^[A-Z0-9_-]+$/, 'Branch code must be alphanumeric'),
  name: z.string().min(2).max(150),
  branchTypeId: z.number().int().positive(),
  parentBranchId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)).optional().nullable(),
  managerEmployeeId: z
    .union([z.string(), z.bigint(), z.number()])
    .transform((v) => (v ? BigInt(v) : null))
    .optional()
    .nullable(),
  email: z.string().email().max(150).optional().nullable().or(z.literal('')),
  phone: z.string().max(30).optional().nullable().or(z.literal('')),
  isActive: z.boolean().default(true),
})

export const assignBranchManagerSchema = z.object({
  branchId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  managerEmployeeId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  reason: z.string().trim().max(500).optional().nullable(),
})

export const createDepartmentSchema = z.object({
  branchId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  parentDepartmentId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)).optional().nullable(),
  code: z.string().min(2).max(30).regex(/^[A-Z0-9_-]+$/, 'Department code must be alphanumeric'),
  name: z.string().min(2).max(150),
  isActive: z.boolean().default(true),
})

export const assignCompanyActivitySchema = z.object({
  companyId: z.union([z.string(), z.bigint(), z.number()]).transform((v) => BigInt(v)),
  businessActivityId: z.number().int().positive(),
  isPrimary: z.boolean().default(false),
})

export const createCompanyWithActivitiesSchema = z
  .object({
    code: z
      .string()
      .min(2, 'Company code must be at least 2 characters')
      .max(30, 'Company code must not exceed 30 characters')
      .regex(/^[A-Z0-9_-]+$/, 'Company code must be alphanumeric uppercase (letters, numbers, hyphens, underscores)'),
    legalName: z.string().min(2, 'Legal name must be at least 2 characters').max(200),
    commercialName: z.string().max(200).optional().nullable().or(z.literal('')),
    taxNumber: z.string().max(100).optional().nullable().or(z.literal('')),
    registrationNumber: z.string().max(100).optional().nullable().or(z.literal('')),
    countryId: z.number().int().positive('Country is required'),
    defaultCurrencyId: z.number().int().positive('Default currency is required'),
    email: z
      .string()
      .email('Invalid email address')
      .max(150)
      .optional()
      .nullable()
      .or(z.literal('')),
    phone: z.string().max(30).optional().nullable().or(z.literal('')),
    website: z
      .string()
      .url('Invalid website URL (e.g. https://example.com)')
      .max(200)
      .optional()
      .nullable()
      .or(z.literal('')),
    isActive: z.boolean().optional().default(true),
    activityIds: z.array(z.number().int().positive()).min(1, 'At least one business activity must be selected'),
    primaryActivityId: z.number().int().positive('A primary business activity must be designated'),
  })
  .refine((data) => data.activityIds.includes(data.primaryActivityId), {
    message: 'The designated primary business activity must be selected in the activities list',
    path: ['primaryActivityId'],
  })

export type UpsertCompanyInput = z.infer<typeof upsertCompanySchema>
export type CreateBranchInput = z.infer<typeof createBranchSchema>
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>
export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>
export type AssignCompanyActivityInput = z.infer<typeof assignCompanyActivitySchema>
export type AssignBranchManagerInput = z.infer<typeof assignBranchManagerSchema>
export type CreateCompanyWithActivitiesInput = z.infer<typeof createCompanyWithActivitiesSchema>
