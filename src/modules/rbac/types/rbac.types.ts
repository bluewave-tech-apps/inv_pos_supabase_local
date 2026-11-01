/**
 * Core RBAC & Authorization Domain Types
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/types/rbac.types
 */

export type ScopeType = 'COMPANY' | 'BRANCH' | 'WAREHOUSE'
export type OverrideEffect = 'GRANT' | 'DENY'
export type RoleType = 'BUSINESS' | 'SYSTEM'
export type AssignmentStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED'
export type OverrideStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED'
export type PermissionSensitivity = 'STANDARD' | 'ELEVATED' | 'SENSITIVE' | 'CRITICAL'
export type ApprovalDocumentType = 'PURCHASE_ORDER' | 'STOCK_ADJUSTMENT' | 'TRANSFER' | 'SALES_RETURN' | 'EXPENSE_CLAIM'
export type ApprovalActionType = 'APPROVED' | 'REJECTED' | 'CANCELLED'

export interface EffectiveScope {
  isCompanyWide: boolean
  accessibleBranchIds: string[]
  accessibleWarehouseIds: string[]
}

export interface PermissionEvaluationContext {
  permissionKey: string
  branchId?: string
  warehouseId?: string
  resourceId?: string
}

export interface AuthorizationDecision {
  allowed: boolean
  reason: string
  evaluatorChain: {
    identityVerified: boolean
    employeeActive: boolean
    roleGrants: string[]
    activeScopes: {
      assignmentId: string
      roleKey: string
      scopeType: ScopeType
      targetIds: string[]
    }[]
    overridesApplied: {
      overrideId: string
      effect: OverrideEffect
      permissionKey: string
      reason: string
    }[]
    finalPrecedence: 'DENY_OVERRIDE' | 'GRANT_OVERRIDE' | 'ROLE_GRANT' | 'DEFAULT_DENY'
  }
}

export interface UserAuthorizationProfile {
  employeeId: string
  fullName: string
  email: string
  status: string
  authUserId?: string | null
  primaryBranchId?: string | null
  roles: Array<{
    roleId: string
    roleKey: string
    roleName: string
    roleType?: RoleType
    scopeType: ScopeType
    targetBranchIds?: string[]
    targetWarehouseIds?: string[]
    targetNames?: string[]
    effectiveFrom?: string
    effectiveTo?: string | null
  }>
  effectivePermissions: string[]
  deniedPermissions?: string[]
  overrides: Array<{
    id: string
    permissionKey: string
    effect: OverrideEffect
    reason: string
    expiresAt: string | null
  }>
  accessibleScreens: string[]
  accessibleModules: string[]
}

export type EmployeeAuthorizationSummary = UserAuthorizationProfile

export interface ModuleEntity {
  id: number
  key: string
  name: string
  description?: string | null
  icon?: string | null
  routePrefix?: string | null
  displayOrder: number
  isActive: boolean
  isNavVisible: boolean
  parentModuleId?: number | null
  childModules?: ModuleEntity[]
  screens?: ScreenEntity[]
  permissions?: PermissionEntity[]
}

export interface ScreenEntity {
  id: number
  moduleId: number
  key: string
  name: string
  description?: string | null
  routePath: string
  requiredPermissionKey: string
  parentScreenId?: number | null
  displayOrder: number
  isActive: boolean
  isNavVisible: boolean
  module?: ModuleEntity
}

export interface PermissionEntity {
  id: string
  key: string
  moduleId: number
  resource: string
  action: string
  displayName: string
  description?: string | null
  sensitivity: PermissionSensitivity
  isActive: boolean
  module?: ModuleEntity
}

export interface RoleEntity {
  id: string
  key: string
  name: string
  description?: string | null
  roleType: RoleType
  isSystemProtected: boolean
  isActive: boolean
  userCount?: number
  permissions?: PermissionEntity[]
  createdAt?: string
  updatedAt?: string
}

export interface RoleAssignmentEntity {
  id: string
  employeeId: string
  employeeName?: string
  roleId: string
  roleKey?: string
  roleName?: string
  scopeType: ScopeType
  effectiveFrom: string
  effectiveTo?: string | null
  status: AssignmentStatus
  assignmentReason?: string | null
  assignedById?: string | null
  assignedByName?: string | null
  scopes?: Array<{
    id: string
    scopeType: 'BRANCH' | 'WAREHOUSE'
    branchId?: string | null
    branchName?: string | null
    warehouseId?: string | null
    warehouseName?: string | null
  }>
}

export interface PermissionOverrideEntity {
  id: string
  employeeId: string
  employeeName?: string
  permissionId: string
  permissionKey?: string
  effect: OverrideEffect
  scopeType?: ScopeType | null
  branchId?: string | null
  branchName?: string | null
  warehouseId?: string | null
  warehouseName?: string | null
  effectiveFrom: string
  effectiveTo?: string | null
  status: OverrideStatus
  reason: string
  createdById: string
  createdByName?: string | null
}

export interface ApprovalPolicyEntity {
  id: string
  documentType: ApprovalDocumentType | string
  name: string
  description?: string | null
  minAmount?: number | null
  maxAmount?: number | null
  minQuantity?: number | null
  maxQuantity?: number | null
  branchId?: string | null
  branchName?: string | null
  warehouseId?: string | null
  warehouseName?: string | null
  approvalLevel: number
  requiredPermissionKey: string
  allowSelfApproval: boolean
  isActive: boolean
}

export interface SecurityAuditLogEntity {
  id: string
  actorAuthId?: string | null
  actorEmployeeId?: string | null
  actorName?: string | null
  eventType: string
  targetEntityType: string
  targetEntityId: string
  targetEmployeeId?: string | null
  targetEmployeeName?: string | null
  oldValues?: Record<string, any> | null
  newValues?: Record<string, any> | null
  reason?: string | null
  ipAddress?: string | null
  userAgent?: string | null
  createdAt: string
}


// ---------------------------------------------------------------------------
// Backward-compatibility aliases for legacy starter scaffolds
// ---------------------------------------------------------------------------

export type SystemRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'STORE_MANAGER'
  | 'CASHIER'
  | 'KITCHEN_STAFF'
  | 'INVENTORY_CLERK'

export type PermissionAction =
  | 'CREATE'
  | 'READ'
  | 'UPDATE'
  | 'DELETE'
  | 'MANAGE'
  | string

export type PermissionSubject =
  | 'INVENTORY'
  | 'ORDERS'
  | 'TABLES'
  | 'USERS'
  | 'REPORTS'
  | 'EVENTS'
  | string
