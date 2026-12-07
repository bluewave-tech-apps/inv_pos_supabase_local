import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { FileCheck2, ArrowLeft } from 'lucide-react'
import {
  getApprovalPoliciesServerFn,
  createApprovalPolicyServerFn,
  toggleApprovalPolicyStatusServerFn,
} from '@/modules/rbac/api/approval.server'
import { getPermissionsCatalogServerFn } from '@/modules/rbac/api/permissions.server'
import { getScopeTargetsServerFn } from '@/modules/rbac/api/assignments.server'
import { ApprovalPoliciesTable } from '@/modules/rbac/components/ApprovalPoliciesTable'
import { ApprovalPolicyDialog } from '@/modules/rbac/components/ApprovalPolicyDialog'
import type { CreateApprovalPolicyInput } from '@/modules/rbac/schemas/approval.schema'

export const Route = createFileRoute('/settings/security/approval-policies')({
  component: ApprovalPoliciesPage,
})

function ApprovalPoliciesPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  // 1. Fetch policies
  const { data: policies = [], isLoading: isLoadingPolicies } = useQuery({
    queryKey: ['security', 'approval-policies'],
    queryFn: () => getApprovalPoliciesServerFn({ data: {} }),
  })

  // 2. Fetch permissions catalog
  const { data: permissions = [] } = useQuery({
    queryKey: ['security', 'permissions'],
    queryFn: () => getPermissionsCatalogServerFn({ data: {} }),
  })

  // 3. Fetch scope targets
  const { data: targetsData } = useQuery({
    queryKey: ['security', 'scope-targets'],
    queryFn: () => getScopeTargetsServerFn(),
  })

  // Toggle active status mutation
  const toggleMutation = useMutation({
    mutationFn: (data: { policyId: string; isActive: boolean }) =>
      toggleApprovalPolicyStatusServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['security', 'approval-policies'] })
    },
  })

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: CreateApprovalPolicyInput) =>
      createApprovalPolicyServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['security', 'approval-policies'] })
    },
  })

  const handleToggleStatus = async (policyId: string, isActive: boolean) => {
    await toggleMutation.mutateAsync({ policyId, isActive })
  }

  const handleCreatePolicy = async (data: CreateApprovalPolicyInput) => {
    try {
      await createMutation.mutateAsync(data)
      return true
    } catch {
      return false
    }
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <FileCheck2 className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">
              {t('security.approvalPolicies.title')}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('security.approvalPolicies.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to={'/settings/security' as any}
            className="inline-flex items-center text-xs text-muted-foreground hover:text-white"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            {t('security.title')}
          </Link>

          <ApprovalPolicyDialog
            permissions={permissions}
            branches={targetsData?.branches || []}
            warehouses={targetsData?.warehouses || []}
            onSubmitPolicy={handleCreatePolicy}
          />
        </div>
      </div>

      {/* Table */}
      <ApprovalPoliciesTable
        policies={policies}
        isLoading={isLoadingPolicies}
        onToggleStatus={handleToggleStatus}
      />
    </div>
  )
}
