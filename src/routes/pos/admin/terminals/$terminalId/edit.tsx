import React, { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ChevronRight, Edit, Eye } from 'lucide-react'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  getAdminTerminalDetailServerFn,
  getTerminalAdminLookupsServerFn,
  updateAdminTerminalServerFn,
} from '@/modules/pos/api/pos-terminals.api'
import { PosRouteErrorFallback, PosStatusBadge } from '@/modules/pos/components/PosErrorBoundary'
import { PosTerminalForm } from '@/modules/pos/components/admin/PosTerminalForm'

export const Route = createFileRoute('/pos/admin/terminals/$terminalId/edit')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Edit POS Terminal',
      description: 'Update terminal inventory rules, active price list, capabilities, and receipt metadata.',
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pos-admin-terminal', terminalId] }),
        queryClient.invalidateQueries({ queryKey: ['pos-admin-terminals'] }),
        queryClient.invalidateQueries({ queryKey: ['pos-terminals'] }),
        queryClient.invalidateQueries({ queryKey: ['pos-products'] }),
        queryClient.invalidateQueries({ queryKey: ['pos-catalog-search'] }),
      ])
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
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        {/* Breadcrumb & Page Header */}
        <div className="space-y-3 border-b border-border pb-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Link to="/pos/admin/terminals" className="hover:text-foreground transition-colors">
              POS Terminals
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <Link
              to="/pos/admin/terminals/$terminalId"
              params={{ terminalId }}
              className="hover:text-foreground transition-colors font-mono"
            >
              {terminal?.terminalCode || terminalId}
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="text-foreground font-medium">Edit Configuration</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" asChild>
                <Link to="/pos/admin/terminals/$terminalId" params={{ terminalId }}>
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Back to Detail
                </Link>
              </Button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="flex items-center gap-2 text-xl sm:text-2xl font-bold">
                    <Edit className="h-5 w-5 text-amber-400" />
                    <span>
                      Edit POS Terminal {terminal ? `(${terminal.terminalCode})` : ''}
                    </span>
                  </h1>
                  {terminal && <PosStatusBadge status={terminal.status} />}
                </div>
                {terminal && (
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                    {terminal.name} &middot; {terminal.storeName} &middot; {terminal.branchName}
                  </p>
                )}
              </div>
            </div>

            {terminal && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/pos/admin/terminals/$terminalId" params={{ terminalId }}>
                  <Eye className="mr-1.5 h-4 w-4" />
                  Inspect Detail
                </Link>
              </Button>
            )}
          </div>
        </div>

        {loadingTerminal || loadingLookups || !terminal || !lookups ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <Card className="h-56 animate-pulse bg-muted/30" />
              <Card className="h-56 animate-pulse bg-muted/30" />
              <Card className="h-48 animate-pulse bg-muted/30" />
            </div>
            <div className="lg:col-span-4">
              <Card className="h-72 animate-pulse bg-muted/30" />
            </div>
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
