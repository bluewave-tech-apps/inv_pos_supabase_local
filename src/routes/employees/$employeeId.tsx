import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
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
    onError: (err: any) => {
      alert(err?.message || 'Failed to deactivate employee')
    },
  })

  const handleDeactivate = () => {
    const reason = window.prompt(t('employees.detail.deactivatePrompt'))
    if (reason && reason.trim()) {
      deactivateMutation.mutate(reason.trim())
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground gap-2 text-xs">
        <Loader2 className="h-4 w-4 animate-spin text-primary-text" />
        {t('employees.detail.loadingProfile')}
      </div>
    )
  }

  if (!employee) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-sm text-muted-foreground">{t('employees.detail.notFound')}</p>
        <Link to="/employees">
          <Button variant="outline" className="border-border text-foreground/85">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t('employees.detail.backToDirectory')}
          </Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <Link to="/employees" className="inline-flex items-center text-xs text-muted-foreground hover:text-white">
        <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
        {t('employees.detail.backToDirectory')}
      </Link>

      <EmployeeDetailsTabs employee={employee} onDeactivate={handleDeactivate} />
    </div>
  )
}
