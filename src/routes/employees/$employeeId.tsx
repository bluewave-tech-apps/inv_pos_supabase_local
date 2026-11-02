import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  getEmployeeDetailServerFn,
  deactivateEmployeeServerFn,
} from '@/modules/employees/api/employees.server'
import { EmployeeDetailsTabs } from '@/modules/employees/components/EmployeeDetailsTabs'

export const Route = createFileRoute('/employees/$employeeId')({
  component: EmployeeDetailPage,
})

function EmployeeDetailPage() {
  const { employeeId } = Route.useParams()
  const queryClient = useQueryClient()

  const { data: employee, isLoading } = useQuery({
    queryKey: ['employee', employeeId],
    queryFn: () => getEmployeeDetailServerFn({ data: { employeeId } }),
  })

  const deactivateMutation = useMutation({
    mutationFn: (reason: string) =>
      deactivateEmployeeServerFn({ data: { employeeId, reason } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', employeeId] })
      queryClient.invalidateQueries({ queryKey: ['employees'] })
    },
  })

  const handleDeactivate = () => {
    const reason = window.prompt(
      'Enter mandatory administrative justification for deactivating this employee:'
    )
    if (reason && reason.trim()) {
      deactivateMutation.mutate(reason.trim())
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400 gap-2 text-xs">
        <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
        Loading employee profile...
      </div>
    )
  }

  if (!employee) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-sm text-slate-400">Employee record not found.</p>
        <Link to="/employees">
          <Button variant="outline" className="border-slate-700 text-slate-300">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Directory
          </Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <Link to="/employees" className="inline-flex items-center text-xs text-slate-400 hover:text-white">
        <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
        Back to Employee Directory
      </Link>

      <EmployeeDetailsTabs employee={employee} onDeactivate={handleDeactivate} />
    </div>
  )
}

