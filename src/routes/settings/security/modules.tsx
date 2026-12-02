import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Layers, ArrowLeft } from 'lucide-react'
import { getModulesRegistryServerFn } from '@/modules/rbac/api/registry.server'
import { ModulesManagementTable } from '@/modules/rbac/components/ModulesManagementTable'

export const Route = createFileRoute('/settings/security/modules')({
  component: ModulesManagementPage,
})

function ModulesManagementPage() {
  const { t } = useTranslation()
  const { data: modules = [] } = useQuery({
    queryKey: ['security', 'modules'],
    queryFn: () => getModulesRegistryServerFn(),
  })

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Layers className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">
              {t('security.modules.title')}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('security.modules.subtitle')}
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

      <ModulesManagementTable modules={modules} />
    </div>
  )
}
