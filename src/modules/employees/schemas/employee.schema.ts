/**
 * Employee Validation Schemas
 * Feature: 003-auth-rbac-system
 * @module modules/employees/schemas/employee.schema
 */

import { z } from 'zod'

export const initialRoleAssignmentSchema = z.object({
  roleId: z.string().uuid('Valid role UUID is required'),
  scopeType: z.enum(['COMPANY', 'BRANCH', 'WAREHOUSE']),
  targetBranchIds: z.array(z.string()).optional(),
  targetWarehouseIds: z.array(z.string()).optional(),
})

export const createEmployeeSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(100),
  lastName: z.string().min(1, 'Last name is required').max(100),
  email: z.string().email('Valid corporate email is required').max(150),
  employeeNumber: z.string().max(50).optional(),
  phone: z.string().max(30).optional().nullable(),
  jobTitle: z.string().max(100).optional().nullable(),
  departmentId: z.string().optional().nullable(),
  primaryBranchId: z.string().min(1, 'Primary reporting branch is required'),
  status: z
    .enum(['DRAFT', 'INVITED', 'PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'DEACTIVATED'])
    .default('ACTIVE'),
  initialPassword: z.string().min(8, 'Temporary password must be at least 8 characters').optional(),
  initialRoles: z.array(initialRoleAssignmentSchema).optional(),
})

export const createEmployeeDirectSchema = createEmployeeSchema.extend({
  phone: z.string().min(1, 'Contact phone is required to send credentials').max(30),
  initialPassword: z.string().min(8, 'Temporary password must be at least 8 characters'),
})

export const inviteEmployeeSchema = createEmployeeSchema.extend({
  emailRedirectTo: z.string().url().optional(),
})

export const updateEmployeeSchema = z.object({
  id: z.string().min(1, 'Employee ID is required'),
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  phone: z.string().max(30).optional().nullable(),
  jobTitle: z.string().max(100).optional().nullable(),
  departmentId: z.string().optional().nullable(),
  primaryBranchId: z.string().optional(),
  status: z
    .enum(['DRAFT', 'INVITED', 'PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'DEACTIVATED'])
    .optional(),
  isPasswordChanged: z.boolean().optional(),
})

export const firstLoginPasswordChangeSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number')
      .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special symbol'),
    confirmPassword: z.string().min(1, 'Password confirmation is required'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })

export const acceptInvitationFormSchema = z
  .object({
    token: z.string().min(1, 'Invitation token is required'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Confirm password is required'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>
export type CreateEmployeeDirectInput = z.infer<typeof createEmployeeDirectSchema>
export type InviteEmployeeInput = z.infer<typeof inviteEmployeeSchema>
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>
export type FirstLoginPasswordChangeInput = z.infer<typeof firstLoginPasswordChangeSchema>
export type AcceptInvitationFormInput = z.infer<typeof acceptInvitationFormSchema>
