/**
 * Contract: Central Authorization Engine Service
 * Feature: 003-auth-rbac-system
 */

export type ScopeType = 'COMPANY' | 'BRANCH' | 'WAREHOUSE'
export type OverrideEffect = 'GRANT' | 'DENY'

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
  roles: Array<{
    roleId: string
    roleKey: string
    roleName: string
    roleType: 'BUSINESS' | 'SYSTEM'
    scopeType: ScopeType
    targetBranchIds: string[]
    targetWarehouseIds: string[]
    effectiveFrom: string
    effectiveTo: string | null
  }>
  effectivePermissions: string[]
  deniedPermissions: string[]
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

export interface IAuthorizationService {
  /**
   * Resolve complete authorization profile for the currently authenticated employee
   */
  getMyAuthorization(): Promise<UserAuthorizationProfile>

  /**
   * Check if current employee has a specific permission under optional operational scope
   */
  hasPermission(context: PermissionEvaluationContext): Promise<boolean>

  /**
   * Check if current employee has access to a registered screen
   */
  hasScreenAccess(screenKey: string): Promise<boolean>

  /**
   * Check if current employee has access to a specific branch
   */
  hasBranchAccess(branchId: string): Promise<boolean>

  /**
   * Check if current employee has access to a specific warehouse
   */
  hasWarehouseAccess(warehouseId: string): Promise<boolean>

  /**
   * Authorize a sensitive business operation within an atomic execution boundary
   */
  authorizeOperation(context: PermissionEvaluationContext): Promise<AuthorizationDecision>
}

