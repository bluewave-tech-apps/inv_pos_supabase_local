/**
 * Contract: Security & Access Administration API
 * Feature: 003-auth-rbac-system
 */

export interface SecurityDashboardMetrics {
  totalEmployees: number
  activeEmployees: number
  pendingInvitations: number
  suspendedEmployees: number
  totalBusinessRoles: number
  totalSystemRoles: number
  activeAssignments: number
  expiringAssignmentsCount: number
  activeOverridesCount: number
  recentSecurityEventsCount: number
}

export interface RoleMatrixItem {
  permissionId: string
  permissionKey: string
  moduleKey: string
  resource: string
  action: string
  displayName: string
  sensitivity: 'STANDARD' | 'ELEVATED' | 'SENSITIVE' | 'CRITICAL'
  roleGrants: Record<string, boolean> // roleKey -> isGranted
}

export interface UpdateRoleMatrixRequest {
  changes: Array<{
    roleId: string
    permissionId: string
    granted: boolean
  }>
  reason?: string
}

export interface CreateRoleAssignmentRequest {
  employeeId: string
  roleId: string
  scopeType: 'COMPANY' | 'BRANCH' | 'WAREHOUSE'
  targetBranchIds?: string[]
  targetWarehouseIds?: string[]
  effectiveFrom?: string
  effectiveTo?: string
  assignmentReason?: string
}

export interface RevokeRoleAssignmentRequest {
  assignmentId: string
  reason: string
}

export interface CreatePermissionOverrideRequest {
  employeeId: string
  permissionId: string
  effect: 'GRANT' | 'DENY'
  scopeType?: 'COMPANY' | 'BRANCH' | 'WAREHOUSE'
  targetBranchId?: string
  targetWarehouseId?: string
  effectiveFrom?: string
  effectiveTo?: string
  reason: string
}

export interface RevokePermissionOverrideRequest {
  overrideId: string
  reason: string
}

export interface SecurityAuditLogFilter {
  actorEmployeeId?: string
  targetEmployeeId?: string
  eventType?: string
  targetEntityType?: string
  startDate?: string
  endDate?: string
  page?: number
  pageSize?: number
}

