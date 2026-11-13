import React, { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Edit } from 'lucide-react'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { Button } from '@/components/ui/button'
import {
  getAdminTerminalDetailServerFn,
  getTerminalAdminLookupsServerFn,
  updateAdminTerminalServerFn,
} from '@/modules/pos/api/pos-terminals.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosTerminalForm } from '@/modules/pos/components/admin/PosTerminalForm'

export const Route = createFileRoute('/pos/admin/terminals/$terminalId/edit')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Edit POS Terminal',
      description: 'Update terminal inventory rules, capabilities, and receipt metadata.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: EditPosTerminalPage,
})

function EditPosTerminalPage() {
  const { terminalId } = Route.useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const { data: terminal, isLoading: loadingTerminal } = useQuery({
    queryKey: ['pos-admin-terminal', terminalId],
    queryFn: () => getAdminTerminalDetailServerFn({ data: { terminalId } }),
  })

  const { data: lookups, isLoading: loadingLookups } = useQuery({
    queryKey: ['pos-terminal-admin-lookups'],
    queryFn: () => getTerminalAdminLookupsServerFn(),
  })

  const updateMutation = useMutation({
    mutationFn: (payload: any) =>
      updateAdminTerminalServerFn({
        data: { terminalId, payload },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['pos-admin-terminal', terminalId] })
      await queryClient.invalidateQueries({ queryKey: ['pos-admin-terminals'] })
      void navigate({
        to: '/pos/admin/terminals/$terminalId',
        params: { terminalId },
      })
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update terminal.')
    },
  })

  return (
    <ScreenGuard screenKey="pos.admin.terminals.edit">
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/pos/admin/terminals/$terminalId" params={{ terminalId }}>
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back to Detail
            </Link>
          </Button>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Edit className="h-5 w-5 text-amber-400" />
            Edit POS Terminal {terminal ? `(${terminal.terminalCode})` : ''}
          </h1>
        </div>

        {loadingTerminal || loadingLookups || !terminal || !lookups ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            Loading terminal configuration...
          </div>
        ) : (
          <PosTerminalForm
            mode="edit"
            initialTerminal={terminal}
            lookups={lookups}
            isSubmitting={updateMutation.isPending}
            errorMessage={errorMessage}
            onSubmit={async (values) => {
              setErrorMessage(null)
              const { storeId: _ignore, ...mutable } = values
              await updateMutation.mutateAsync(mutable)
            }}
            onCancel={() =>
              void navigate({
                to: '/pos/admin/terminals/$terminalId',
                params: { terminalId },
              })
            }
          />
        )}
      </div>
    </ScreenGuard>
  )
}

