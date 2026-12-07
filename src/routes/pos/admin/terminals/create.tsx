import React, { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, Monitor } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { Button } from '@/components/ui/button'
import {
  createAdminTerminalServerFn,
  getTerminalAdminLookupsServerFn,
} from '@/modules/pos/api/pos-terminals.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosTerminalForm } from '@/modules/pos/components/admin/PosTerminalForm'

export const Route = createFileRoute('/pos/admin/terminals/create')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.terminalsCreateTitle'),
      description: i18n.t('pos:adminSeo.terminalsCreateDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: CreatePosTerminalPage,
})

function CreatePosTerminalPage() {
  const { t } = useTranslation('pos')
  const navigate = useNavigate()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const { data: lookups, isLoading } = useQuery({
    queryKey: ['pos-terminal-admin-lookups'],
    queryFn: () => getTerminalAdminLookupsServerFn(),
  })

  const createMutation = useMutation({
    mutationFn: ({ payload, initialStatus }: { payload: any; initialStatus?: 'DRAFT' | 'ACTIVE' }) =>
      createAdminTerminalServerFn({
        data: { payload, initialStatus: initialStatus ?? 'DRAFT' },
      }),
    onSuccess: (created) => {
      void navigate({
        to: '/pos/admin/terminals/$terminalId',
        params: { terminalId: created.id },
      })
    },
    onError: (err) => {
      setErrorMessage(
        err instanceof Error ? err.message : t('adminRoutes.terminals.createErrorFallback')
      )
    },
  })

  return (
    <ScreenGuard screenKey="pos.admin.terminals.create">
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/pos/admin/terminals">
              <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
              {t('adminRoutes.common.back')}
            </Link>
          </Button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <Monitor className="h-5 w-5 text-amber-400" />
              {t('adminRoutes.terminals.createTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('adminRoutes.terminals.createSubtitle')}
            </p>
          </div>
        </div>

        {isLoading || !lookups ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            {t('adminRoutes.terminals.loadingLookups')}
          </div>
        ) : (
          <PosTerminalForm
            mode="create"
            lookups={lookups}
            isSubmitting={createMutation.isPending}
            errorMessage={errorMessage}
            onSubmit={async (values, initialStatus) => {
              setErrorMessage(null)
              await createMutation.mutateAsync({ payload: values, initialStatus })
            }}
            onCancel={() => void navigate({ to: '/pos/admin/terminals' })}
          />
        )}
      </div>
    </ScreenGuard>
  )
}

