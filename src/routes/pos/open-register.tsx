import React from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Vault } from 'lucide-react'
import { Button } from '@/components/ui/button'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { listCashRegistersServerFn } from '@/modules/pos/api/pos-registers.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { OpenRegisterForm } from '@/modules/pos/components/OpenRegisterForm'
import { usePosOperatorStore } from '@/modules/pos/stores/pos-operator.store'

export const Route = createFileRoute('/pos/open-register')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.openRegisterTitle'),
      description: i18nInstance.t('pos:opsSeo.openRegisterDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: OpenCashRegisterPage,
})

function OpenCashRegisterPage() {
  const { t } = useTranslation('pos')
  const navigate = useNavigate()
  const { activeTerminal, setSessionIds } = usePosOperatorStore()

  const { data: registers = [], isLoading } = useQuery({
    queryKey: ['pos-cash-registers', activeTerminal?.storeId],
    queryFn: () =>
      listCashRegistersServerFn({
        data: activeTerminal?.storeId ? { storeId: activeTerminal.storeId } : {},
      }),
  })

  return (
    <ScreenGuard screenKey="pos.ops.open_register">
      <div className="mx-auto max-w-2xl space-y-6 p-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/pos">
              <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
              {t('opsRoutes.nav.backToPos')}
            </Link>
          </Button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <Vault className="h-5 w-5 text-amber-400" />
              {t('opsRoutes.openRegister.title')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {activeTerminal
                ? t('opsRoutes.openRegister.terminalContext', {
                    code: activeTerminal.terminalCode,
                    store: activeTerminal.storeName,
                  })
                : t('opsRoutes.openRegister.defaultSubtitle')}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            {t('opsRoutes.openRegister.loading')}
          </div>
        ) : (
          <OpenRegisterForm
            registers={registers}
            defaultTerminalId={activeTerminal?.terminalId ?? null}
            onOpened={(session) => {
              setSessionIds({ registerSessionId: session.id })
              void navigate({ to: '/pos' })
            }}
          />
        )}
      </div>
    </ScreenGuard>
  )
}

