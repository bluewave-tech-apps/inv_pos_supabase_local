import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ClipboardList } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { listRegisterSessionsServerFn } from '@/modules/pos/api/pos-registers.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { RegisterSessionsList } from '@/modules/pos/components/admin/RegisterSessionsList'

export const Route = createFileRoute('/pos/admin/register-sessions')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.registerSessionsTitle'),
      description: i18n.t('pos:adminSeo.registerSessionsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: RegisterSessionsAdminPage,
})

function RegisterSessionsAdminPage() {
  const { t } = useTranslation('pos')
  const { hasPermission } = useAuthorization()

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['pos-register-sessions'],
    queryFn: () => listRegisterSessionsServerFn({ data: { limit: 100 } }),
  })

  return (
    <ScreenGuard screenKey="pos.admin.register_sessions">
      <div className="mx-auto max-w-7xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin/registers">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('adminRoutes.common.cashRegisters')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <ClipboardList className="h-5 w-5 text-amber-400" />
                {t('adminRoutes.registerSessions.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('adminRoutes.registerSessions.subtitle')}
              </p>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            {t('adminRoutes.registerSessions.loading')}
          </div>
        ) : (
          <RegisterSessionsList
            sessions={sessions}
            canReconcile={hasPermission('pos.register_session.reconcile')}
            canForceClose={hasPermission('pos.register_session.force_close')}
          />
        )}
      </div>
    </ScreenGuard>
  )
}

