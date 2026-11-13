import React from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Vault } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { listCashRegistersServerFn } from '@/modules/pos/api/pos-registers.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { OpenRegisterForm } from '@/modules/pos/components/OpenRegisterForm'
import { usePosOperatorStore } from '@/modules/pos/stores/pos-operator.store'

export const Route = createFileRoute('/pos/open-register')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Open Cash Register',
      description: 'Declare opening cash float and open a POS cash drawer session.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: OpenCashRegisterPage,
})

function OpenCashRegisterPage() {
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
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back to POS
            </Link>
          </Button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <Vault className="h-5 w-5 text-amber-400" />
              Open Cash Register
            </h1>
            <p className="text-sm text-muted-foreground">
              {activeTerminal
                ? `Terminal ${activeTerminal.terminalCode} (${activeTerminal.storeName})`
                : 'Select a store cash register and verify opening float.'}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            Loading store cash registers...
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

