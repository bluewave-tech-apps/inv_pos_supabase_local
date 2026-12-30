import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Shield, ArrowLeft } from 'lucide-react'
import { getRolesServerFn, duplicateRoleServerFn } from '@/modules/rbac/api/roles.server'
import { RolesManagementTable } from '@/modules/rbac/components/RolesManagementTable'
import type { RoleEntity } from '@/modules/rbac/types/rbac.types'

export const Route = createFileRoute('/settings/security/roles/')({
  component: RolesManagementPage,
})

function RolesManagementPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const { data: roles = [] } = useQuery({
    queryKey: ['security', 'roles'],
    queryFn: () => getRolesServerFn(),
  })

  const duplicateMutation = useMutation({
    mutationFn: (data: { sourceRoleId: string; newKey: string; newName: string }) =>
      duplicateRoleServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['security', 'roles'] })
    },
  })

  const handleDuplicate = (role: RoleEntity) => {
    const newName = window.prompt(`Enter display name for cloned copy of "${role.name}":`, `${role.name} (Copy)`)
    if (!newName) return
    const newKey = window.prompt(`Enter unique programmatic key:`, `${role.key}_copy`)
    if (!newKey) return

    duplicateMutation.mutate({
      sourceRoleId: role.id,
      newKey,
      newName,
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
              {t('security.roles.title')}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('security.roles.subtitle')}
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

      <RolesManagementTable roles={roles} onDuplicate={handleDuplicate} />
    </div>
  )
}
