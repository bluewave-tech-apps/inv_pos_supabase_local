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
  email: z.string().email().max(150).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  isActive: z.boolean().default(true),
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

export type UpsertCompanyInput = z.infer<typeof upsertCompanySchema>
export type CreateBranchInput = z.infer<typeof createBranchSchema>
export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>
export type AssignCompanyActivityInput = z.infer<typeof assignCompanyActivitySchema>

