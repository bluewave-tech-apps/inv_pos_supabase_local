/**
 * Role Assignment Validation Schemas
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/schemas/assignment.schema
 */

import { z } from 'zod'

export const createRoleAssignmentSchema = z
  .object({
    employeeId: z.string().min(1, 'Employee is required'),
    roleId: z.string().uuid('Valid role UUID is required'),
    scopeType: z.enum(['COMPANY', 'BRANCH', 'WAREHOUSE']),
    targetBranchIds: z.array(z.string()).optional(),
    targetWarehouseIds: z.array(z.string()).optional(),
    effectiveFrom: z.string().optional(),
    effectiveTo: z.string().optional().nullable(),
    assignmentReason: z.string().optional().nullable(),
  })
  .refine(
    (data) => {
      if (data.scopeType === 'BRANCH') {
        return data.targetBranchIds && data.targetBranchIds.length > 0
      }
      if (data.scopeType === 'WAREHOUSE') {
        return data.targetWarehouseIds && data.targetWarehouseIds.length > 0
      }
      return true
    },
    {
      message: 'Scope targets (branches or warehouses) must be selected for non-company scopes',
      path: ['targetBranchIds'],
    }
  )

export const revokeRoleAssignmentSchema = z.object({
  assignmentId: z.string().uuid('Valid assignment UUID is required'),
  revocationReason: z.string().min(1, 'Revocation justification is mandatory'),
})

export type CreateRoleAssignmentInput = z.infer<typeof createRoleAssignmentSchema>
export type RevokeRoleAssignmentInput = z.infer<typeof revokeRoleAssignmentSchema>

