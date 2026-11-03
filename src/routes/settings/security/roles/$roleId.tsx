import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { getRoleDetailServerFn } from '@/modules/rbac/api/roles.server'
import { RoleDetailsTabs } from '@/modules/rbac/components/RoleDetailsTabs'

export const Route = createFileRoute('/settings/security/roles/$roleId')({
  component: RoleDetailPage,
})

function RoleDetailPage() {
  const { t } = useTranslation()
  const { roleId } = Route.useParams()

  const { data: role, isLoading } = useQuery({
    queryKey: ['security', 'role', roleId],
    queryFn: () => getRoleDetailServerFn({ data: { roleId } }),
  })

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400 gap-2 text-xs">
        <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
        {t('common.actions.loading')}
      </div>
    )
  }

  if (!role) {
    return (
      <div className="p-8 text-center text-slate-400 text-xs">
        {t('security.roles.noRoles')}
      </div>
    )
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <Link
        to={'/settings/security/roles' as any}
        className="inline-flex items-center text-xs text-slate-400 hover:text-white"
      >
        <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
        {t('security.roles.title')}
      </Link>

      <RoleDetailsTabs role={role as any} />
    </div>
  )
}
