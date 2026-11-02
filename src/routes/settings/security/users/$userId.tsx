import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Shield, ArrowLeft, Loader2, AlertCircle } from 'lucide-react'
import { getEmployeeAuthorizationTraceServerFn } from '@/modules/rbac/api/overrides.server'
import { AuthorizationProfileView } from '@/modules/rbac/components/AuthorizationProfileView'

export const Route = createFileRoute('/settings/security/users/$userId')({
  component: UserAuthorizationProfilePage,
})

function UserAuthorizationProfilePage() {
  const { userId } = Route.useParams()

  const {
    data: profile,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['security', 'user-trace', userId],
    queryFn: () => getEmployeeAuthorizationTraceServerFn({ data: { employeeId: userId } }),
  })

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Shield className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Authorization Profile & Decision Trace
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time security diagnosis inspecting active roles, operational scopes, and strict override evaluations.
          </p>
        </div>

        <Link
          to={'/settings/security' as any}
          className="inline-flex items-center text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          Security Dashboard
        </Link>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-24 text-slate-500 text-xs gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          Evaluating authorization profile...
        </div>
      ) : error || !profile ? (
        <div className="p-6 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-400 text-xs space-y-2">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="h-4 w-4" />
            Failed to load authorization profile
          </div>
          <p>{(error as any)?.message || 'Employee not found or no authorization profile available.'}</p>
        </div>
      ) : (
        <AuthorizationProfileView profile={profile} />
      )}
    </div>
  )
}

