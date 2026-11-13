/**
 * Scope Assignments Zod Validation Schemas
 * Feature: 012-price-list-engine
 * @module modules/pricing/schemas/assignment.schema
 */

import { z } from 'zod'

export const ScopeTypeEnum = z.enum([
  'CUSTOMER',
  'CUSTOMER_GROUP',
  'POS_TERMINAL',
  'STORE',
  'BRANCH',
  'SALES_CHANNEL',
  'COMPANY',
])

export const CreateAssignmentRequestSchema = z
  .object({
    companyId: z.string().min(1, 'Company ID is required'),
    priceListId: z.string().min(1, 'Price List ID is required'),
    scopeType: ScopeTypeEnum,
    targetId: z.string().optional().nullable(),
    salesChannelId: z.string().uuid().optional().nullable(),
    isDefault: z.boolean().default(false),
    priority: z.number().int().min(1, 'Priority must be at least 1').default(1),
    validFrom: z.string().datetime(),
    validTo: z.string().datetime().optional().nullable(),
    isActive: z.boolean().default(true),
  })
  .refine(
    (data) =>
      data.scopeType === 'COMPANY'
        ? !data.targetId
        : Boolean(data.targetId || (data.scopeType === 'SALES_CHANNEL' && data.salesChannelId)),
    {
      message: 'Target ID must be null for COMPANY scope and is required for non-company scopes',
      path: ['targetId'],
    }
  )
  .refine(
    (data) => {
      if (!data.validTo) return true
      return new Date(data.validTo).getTime() >= new Date(data.validFrom).getTime()
    },
    {
      message: 'validTo must be greater than or equal to validFrom',
      path: ['validTo'],
    }
  )

export const UpdateAssignmentRequestSchema = z.object({
  priority: z.number().int().min(1).optional(),
  isDefault: z.boolean().optional(),
  validFrom: z.string().datetime().optional(),
  validTo: z.string().datetime().optional().nullable(),
  isActive: z.boolean().optional(),
})

export const CheckAssignmentConflictRequestSchema = z.object({
  companyId: z.string().min(1),
  scopeType: ScopeTypeEnum,
  targetId: z.string().optional().nullable(),
  priority: z.number().int(),
  validFrom: z.string().datetime(),
  validTo: z.string().datetime().optional().nullable(),
  excludeAssignmentId: z.string().optional().nullable(),
})

export const CheckAssignmentConflictResultSchema = z.object({
  hasConflict: z.boolean(),
  conflictingAssignments: z.array(
    z.object({
      id: z.string(),
      priceListId: z.string(),
      priceListCode: z.string(),
      priceListName: z.string(),
      scopeType: ScopeTypeEnum,
      targetId: z.string().optional().nullable(),
      priority: z.number().int(),
      validFrom: z.string().datetime(),
      validTo: z.string().datetime().optional().nullable(),
    })
  ),
  message: z.string(),
})

export type ScopeType = z.infer<typeof ScopeTypeEnum>
export type CreateAssignmentInput = z.infer<typeof CreateAssignmentRequestSchema>
export type UpdateAssignmentInput = z.infer<typeof UpdateAssignmentRequestSchema>
export type CheckAssignmentConflictInput = z.infer<typeof CheckAssignmentConflictRequestSchema>
export type CheckAssignmentConflictResult = z.infer<typeof CheckAssignmentConflictResultSchema>
