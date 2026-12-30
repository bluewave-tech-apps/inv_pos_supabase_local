import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Shield, ArrowLeft } from 'lucide-react'
import {
  getRoleAssignmentsServerFn,
  revokeRoleAssignmentServerFn,
  createRoleAssignmentServerFn,
  getScopeTargetsServerFn,
} from '@/modules/rbac/api/assignments.server'
import { getRolesServerFn } from '@/modules/rbac/api/roles.server'
import { getEmployeesServerFn } from '@/modules/employees/api/employees.server'
import { RoleAssignmentsTable } from '@/modules/rbac/components/RoleAssignmentsTable'
import { RoleAssignmentDialog } from '@/modules/rbac/components/RoleAssignmentDialog'
import type { CreateRoleAssignmentInput } from '@/modules/rbac/schemas/assignment.schema'

export const Route = createFileRoute('/settings/security/assignments')({
  component: RoleAssignmentsPage,
})

function RoleAssignmentsPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  // 1. Fetch assignments
  const { data: assignmentsData, isLoading: isLoadingAssignments } = useQuery({
    queryKey: ['security', 'assignments'],
    queryFn: () => getRoleAssignmentsServerFn({ data: {} }),
  })

  // 2. Fetch roles
  const { data: roles = [] } = useQuery({
    queryKey: ['security', 'roles'],
    queryFn: () => getRolesServerFn(),
  })

  // 3. Fetch employees
  const { data: employeesData } = useQuery({
    queryKey: ['employees', 'list'],
    queryFn: () => getEmployeesServerFn({ data: { limit: 100 } }),
  })

  // 4. Fetch scope targets (branches & warehouses)
  const { data: targetsData } = useQuery({
    queryKey: ['security', 'scope-targets'],
    queryFn: () => getScopeTargetsServerFn(),
  })

  // Revoke mutation
  const revokeMutation = useMutation({
    mutationFn: (data: { assignmentId: string; revocationReason: string }) =>
      revokeRoleAssignmentServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['security', 'assignments'] })
    },
  })

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: CreateRoleAssignmentInput) =>
      createRoleAssignmentServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['security', 'assignments'] })
      setIsDialogOpen(false)
    },
  })

  const handleRevoke = async (assignmentId: string, reason: string) => {
    await revokeMutation.mutateAsync({
      assignmentId,
      revocationReason: reason,
    })
  }

  const handleCreateAssignment = async (data: CreateRoleAssignmentInput) => {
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
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Shield className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">
              {t('security.assignments.title')}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('security.assignments.subtitle')}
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

          <RoleAssignmentDialog
            roles={roles}
            employees={employeesData?.employees || []}
            branches={targetsData?.branches || []}
            warehouses={targetsData?.warehouses || []}
            onSubmitAssignment={handleCreateAssignment}
          />
        </div>
      </div>

      {/* Table */}
      <RoleAssignmentsTable
        assignments={assignmentsData?.assignments || []}
        isLoading={isLoadingAssignments}
        onRevoke={handleRevoke}
      />
    </div>
  )
}
