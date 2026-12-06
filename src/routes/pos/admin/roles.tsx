import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Shield } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { getPosRolesMatrixServerFn } from '@/modules/pos/api/pos-employees.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosRoleMatrixView } from '@/modules/pos/components/admin/PosRoleMatrixView'

export const Route = createFileRoute('/pos/admin/roles')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.rolesTitle'),
      description: i18n.t('pos:adminSeo.rolesDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosRolesAdminPage,
})

function PosRolesAdminPage() {
  const { t } = useTranslation('pos')
  const { data, isLoading } = useQuery({
    queryKey: ['pos-roles-matrix'],
    queryFn: () => getPosRolesMatrixServerFn(),
  })

  return (
    <ScreenGuard screenKey="pos.admin.roles">
      <div className="mx-auto max-w-7xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin/terminals">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('adminRoutes.common.posTerminals')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Shield className="h-5 w-5 text-amber-400" />
                {t('adminRoutes.roles.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('adminRoutes.roles.subtitle')}
              </p>
            </div>
          </div>
        </div>

        {isLoading || !data ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            {t('adminRoutes.roles.loading')}
          </div>
        ) : (
          <PosRoleMatrixView roles={data.roles} permissions={data.permissions} />
        )}
      </div>
    </ScreenGuard>
  )
}

