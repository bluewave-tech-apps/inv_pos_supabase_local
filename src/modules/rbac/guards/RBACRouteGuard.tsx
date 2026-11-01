import React from 'react'
import { SystemRole, PermissionAction, PermissionSubject } from '../types/rbac.types'

interface RBACRouteGuardProps {
  requiredRole?: SystemRole | SystemRole[]
  requiredPermission?: {
    action: PermissionAction
    subject: PermissionSubject
  }
  userRoles?: string[]
  userPermissions?: string[]
  children: React.ReactNode
  fallback?: React.ReactNode
}

export const RBACRouteGuard: React.FC<RBACRouteGuardProps> = ({
  requiredRole,
  requiredPermission,
  userRoles = ['ADMIN'], // Default mock for development
  userPermissions = ['MANAGE:ALL'],
  children,
  fallback = (
    <div className="rounded border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
      Access Denied: You do not possess the required permissions to view this resource.
    </div>
  ),
}) => {
  let hasRole = true
  if (requiredRole) {
    const rolesToCheck = Array.isArray(requiredRole)
      ? requiredRole
      : [requiredRole]
    hasRole = rolesToCheck.some((r) => userRoles.includes(r))
  }

  let hasPermission = true
  if (requiredPermission) {
    const permKey = `${requiredPermission.action}:${requiredPermission.subject}`
    hasPermission =
      userPermissions.includes(permKey) ||
      userPermissions.includes('MANAGE:ALL')
  }

  if (!hasRole || !hasPermission) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

export default RBACRouteGuard
