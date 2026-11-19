/**
 * Employee Management Types
 * Feature: 003-auth-rbac-system
 * @module modules/employees/types/employee.types
 */

import type { ScopeType } from '@/modules/rbac/types/rbac.types'

export type EmployeeStatus =
  | 'DRAFT'
  | 'INVITED'
  | 'PENDING_VERIFICATION'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'BLOCKED'
  | 'DEACTIVATED'

export interface InitialRoleAssignmentInput {
  roleId: string
  scopeType: ScopeType
  targetBranchIds?: string[]
  targetWarehouseIds?: string[]
}

export interface CreateEmployeeInput {
  firstName: string
  lastName: string
  email: string
  employeeNumber?: string
  phone?: string
  jobTitle?: string
  departmentId?: string
  primaryBranchId: string
  status?: EmployeeStatus
  initialPassword?: string
  initialRoles?: InitialRoleAssignmentInput[]
}

export interface InviteEmployeeInput extends CreateEmployeeInput {
  emailRedirectTo?: string
}

export interface UpdateEmployeeInput {
  id: string
  firstName?: string
  lastName?: string
  phone?: string
  jobTitle?: string
  departmentId?: string | null
  primaryBranchId?: string
  status?: EmployeeStatus
}

export interface EmployeeListItem {
  id: string
  authUserId?: string | null
  employeeNumber: string
  firstName: string
  lastName: string
  fullName: string
  email: string
  phone?: string | null
  jobTitle?: string | null
  departmentId?: string | null
  departmentName?: string | null
  primaryBranchId: string
  primaryBranchName?: string | null
  status: EmployeeStatus
  isAuthLinked: boolean
  isPasswordChanged: boolean
  activeRoleNames: string[]
  invitedAt?: string | null
  joinedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface ManagedBranchSummary {
  id: string
  branchCode: string
  name: string
  isActive: boolean
}

export interface EmployeeDetail extends EmployeeListItem {
  managedBranch?: ManagedBranchSummary | null
  roles: Array<{
    assignmentId: string
    roleId: string
    roleKey: string
    roleName: string
    roleType: 'BUSINESS' | 'SYSTEM'
    scopeType: ScopeType
    status: string
    effectiveFrom: string
    effectiveTo?: string | null
    scopes: Array<{
      scopeType: 'BRANCH' | 'WAREHOUSE'
      targetId: string
      targetName: string
    }>
  }>
  overrides: Array<{
    id: string
    permissionKey: string
    permissionDisplayName: string
    effect: 'GRANT' | 'DENY'
    scopeType?: ScopeType | null
    status: string
    reason: string
    effectiveFrom: string
    effectiveTo?: string | null
  }>
}

