import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Monitor, ArrowLeft } from 'lucide-react'
import {
  getScreensRegistryServerFn,
  getModulesRegistryServerFn,
} from '@/modules/rbac/api/registry.server'
import { ScreensManagementTable } from '@/modules/rbac/components/ScreensManagementTable'

export const Route = createFileRoute('/settings/security/screens')({
  component: ScreensManagementPage,
})

function ScreensManagementPage() {
  const { t } = useTranslation()
  const { data: screens = [] } = useQuery({
    queryKey: ['security', 'screens'],
    queryFn: () => getScreensRegistryServerFn({ data: {} }),
  })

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
              <Monitor className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">
              {t('security.screens.title')}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('security.screens.subtitle')}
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

      <ScreensManagementTable screens={screens} modules={modules} />
    </div>
  )
}
