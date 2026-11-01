import { useQuery } from '@tanstack/react-query'
import { getRolesServerFn, getPermissionsServerFn } from '../api/rbac.server'

export const RBAC_KEYS = {
  all: ['rbac'] as const,
  roles: () => [...RBAC_KEYS.all, 'roles'] as const,
  permissions: () => [...RBAC_KEYS.all, 'permissions'] as const,
}

export function useRolesQuery() {
  return useQuery({
    queryKey: RBAC_KEYS.roles(),
    queryFn: async () => getRolesServerFn(),
  })
}

export function usePermissionsQuery() {
  return useQuery({
    queryKey: RBAC_KEYS.permissions(),
    queryFn: async () => getPermissionsServerFn(),
  })
}
