import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { getAdminTerminalDetailServerFn } from '@/modules/pos/api/pos-terminals.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosEmployeeAssignmentPanel } from '@/modules/pos/components/admin/PosEmployeeAssignmentPanel'

export const Route = createFileRoute('/pos/admin/terminals/$terminalId/employees')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.terminalEmployeesTitle'),
      description: i18n.t('pos:adminSeo.terminalEmployeesDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: TerminalEmployeesPage,
})

function TerminalEmployeesPage() {
  const { t } = useTranslation('pos')
  const { terminalId } = Route.useParams()
  const { hasPermission } = useAuthorization()

  const { data: terminal, isLoading } = useQuery({
    queryKey: ['pos-admin-terminal', terminalId],
    queryFn: () => getAdminTerminalDetailServerFn({ data: { terminalId } }),
  })

  return (
    <ScreenGuard screenKey="pos.admin.terminals.employees">
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin/terminals/$terminalId" params={{ terminalId }}>
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('adminRoutes.common.terminalDetail')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Users className="h-5 w-5 text-amber-400" />
                {t('adminRoutes.terminals.employeesTitle')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {terminal
                  ? t('adminRoutes.terminals.employeesTerminalSubtitle', {
                      code: terminal.terminalCode,
                      name: terminal.name,
                      store: terminal.storeName ?? terminal.storeId,
                    })
                  : t('adminRoutes.terminals.employeesDefaultSubtitle')}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/pos/admin/roles">{t('adminRoutes.terminals.viewRoleMatrix')}</Link>
          </Button>
        </div>

        {isLoading || !terminal ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            {t('adminRoutes.terminals.loadingRoster')}
          </div>
        ) : (
          <PosEmployeeAssignmentPanel
            terminalId={terminal.id}
            terminalCode={terminal.terminalCode}
            terminalName={terminal.name}
            canManageAssignments={hasPermission('pos.employee.assign')}
            canResetPins={hasPermission('pos.pin.reset_others')}
            canUnlockPins={hasPermission('pos.pin.unlock')}
          />
        )}
      </div>
    </ScreenGuard>
  )
}
