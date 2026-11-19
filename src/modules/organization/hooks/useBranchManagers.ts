/**
 * TanStack Query hooks for Branch Manager assignment and directory lookups
 * @module modules/organization/hooks/useBranchManagers
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  listEligibleBranchManagersServerFn,
  assignBranchManagerServerFn,
} from '../api/organization.server'
import type { AssignBranchManagerInput } from '../schemas/organization.schema'
import type { EligibleBranchManagerOption } from '../types/organization.types'

export const BRANCH_MANAGER_QUERY_KEYS = {
  all: ['organization', 'branch-managers'] as const,
  eligible: (companyId: string, currentBranchId?: string) =>
    [...BRANCH_MANAGER_QUERY_KEYS.all, 'eligible', companyId, currentBranchId ?? ''] as const,
}

/**
 * Hook to retrieve eligible active employees for branch manager assignment
 */
export function useEligibleBranchManagers(companyId?: string, currentBranchId?: string) {
  return useQuery<EligibleBranchManagerOption[]>({
    queryKey: BRANCH_MANAGER_QUERY_KEYS.eligible(companyId || '', currentBranchId),
    queryFn: async () => {
      if (!companyId) return []
      return listEligibleBranchManagersServerFn({
        data: {
          companyId,
          currentBranchId,
        },
      })
    },
    enabled: Boolean(companyId),
    staleTime: 30 * 1000,
  })
}

/**
 * Hook to assign or reassign a branch manager
 */
export function useAssignBranchManager() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: AssignBranchManagerInput) =>
      assignBranchManagerServerFn({ data: input }),
    onSuccess: (_data, variables) => {
      // Invalidate related caches
      queryClient.invalidateQueries({ queryKey: ['organization', 'branch-managers'] })
      queryClient.invalidateQueries({ queryKey: ['organization', 'branches'] })
      queryClient.invalidateQueries({ queryKey: ['organization', 'branch-tree'] })
      queryClient.invalidateQueries({ queryKey: ['organization', 'branch', variables.branchId] })
      queryClient.invalidateQueries({ queryKey: ['employees'] })
    },
  })
}
