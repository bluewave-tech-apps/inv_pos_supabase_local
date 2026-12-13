import { z } from 'zod'

const optionalTrimmedString = (max: number) =>
  z.preprocess(
    (v) =>
      typeof v === 'string' && v.trim() === ''
        ? null
        : typeof v === 'string'
          ? v.trim()
          : v,
    z.string().max(max).nullable().optional(),
  )

export const upsertCompanySchema = z.object({
  id: z.string().trim().min(1).optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, 'Company code must be at least 2 characters')
    .max(30, 'Company code must not exceed 30 characters')
    .regex(
      /^[A-Z0-9_-]+$/,
      'Company code must be alphanumeric uppercase (letters, numbers, hyphens, underscores)',
    ),
  legalName: z.string().trim().min(2, 'Legal name must be at least 2 characters').max(200),
  commercialName: optionalTrimmedString(200),
  taxNumber: optionalTrimmedString(100),
  registrationNumber: optionalTrimmedString(100),
  countryId: z.coerce.number().int().positive('Country is required'),
  defaultCurrencyId: z.coerce.number().int().positive('Default currency is required'),
  email: z.preprocess(
    (v) =>
      typeof v === 'string' && v.trim() === ''
        ? null
        : typeof v === 'string'
          ? v.trim()
          : v,
    z.string().email('Invalid email address').max(150).nullable().optional(),
  ),
  phone: optionalTrimmedString(30),
  website: z.preprocess(
    (v) =>
      typeof v === 'string' && v.trim() === ''
        ? null
        : typeof v === 'string'
          ? v.trim()
          : v,
    z
      .string()
      .url('Invalid website URL (e.g. https://example.com)')
      .max(200)
      .nullable()
      .optional(),
  ),
  isActive: z.boolean().default(true),
})

export const companyProfileFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Company code must be at least 2 characters')
    .max(30, 'Company code must not exceed 30 characters')
    .regex(
      /^[A-Za-z0-9_-]+$/,
      'Company code must be alphanumeric (letters, numbers, hyphens, underscores)',
    ),
  legalName: z.string().trim().min(2, 'Legal name must be at least 2 characters').max(200),
  commercialName: z.string().max(200),
  taxNumber: z.string().max(100),
  registrationNumber: z.string().max(100),
  countryId: z.number().int().positive('Country is required'),
  defaultCurrencyId: z.number().int().positive('Default currency is required'),
  email: z
    .string()
    .max(150)
    .refine(
      (v) => v.trim() === '' || z.string().email().safeParse(v.trim()).success,
      'Invalid email address',
    ),
  phone: z.string().max(30),
  website: z
    .string()
    .max(200)
    .refine(
      (v) => v.trim() === '' || z.string().url().safeParse(v.trim()).success,
      'Invalid website URL (e.g. https://example.com)',
    ),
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
export type CompanyProfileFormValues = z.infer<typeof companyProfileFormSchema>
export type CreateBranchInput = z.infer<typeof createBranchSchema>
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>
export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>
export type AssignCompanyActivityInput = z.infer<typeof assignCompanyActivitySchema>
export type AssignBranchManagerInput = z.input<typeof assignBranchManagerSchema>
export type CreateCompanyWithActivitiesInput = z.infer<typeof createCompanyWithActivitiesSchema>
