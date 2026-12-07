import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Shield, ArrowLeft } from 'lucide-react'
import { getRolesServerFn, updateRoleMatrixServerFn } from '@/modules/rbac/api/roles.server'
import { getPermissionsCatalogServerFn } from '@/modules/rbac/api/permissions.server'
import { RolePermissionMatrix } from '@/modules/rbac/components/RolePermissionMatrix'

export const Route = createFileRoute('/settings/security/role-matrix')({
  component: RoleMatrixPage,
})

function RoleMatrixPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const { data: roles = [] } = useQuery({
    queryKey: ['security', 'roles'],
    queryFn: () => getRolesServerFn(),
  })

  const { data: permissions = [] } = useQuery({
    queryKey: ['security', 'permissions'],
    queryFn: () => getPermissionsCatalogServerFn({ data: {} }),
  })

  const saveMutation = useMutation({
    mutationFn: (vars: { roleId: string; permissionIdsToAdd: string[]; permissionIdsToRemove: string[] }) =>
      updateRoleMatrixServerFn({ data: vars }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['security', 'roles'] })
      queryClient.invalidateQueries({ queryKey: ['security', 'permissions'] })
    },
  })

  const handleSave = async (roleId: string, addedIds: string[], removedIds: string[]) => {
    await saveMutation.mutateAsync({
      roleId,
      permissionIdsToAdd: addedIds,
      permissionIdsToRemove: removedIds,
    })
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Shield className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">
              {t('security.matrix.title')}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('security.matrix.subtitle')}
          </p>
        </div>

        <Link
          to={'/settings/security' as any}
          className="inline-flex items-center text-xs text-muted-foreground hover:text-white"
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          {t('security.title')}
        </Link>
      </div>

      <RolePermissionMatrix
        roles={roles}
        permissions={permissions}
        onSave={handleSave}
      />
    </div>
  )
}
