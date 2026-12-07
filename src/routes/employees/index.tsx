import React from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Users } from 'lucide-react'
import { getEmployeesServerFn } from '@/modules/employees/api/employees.server'
import { EmployeeListTable } from '@/modules/employees/components/EmployeeListTable'
import { EmployeeInviteWizard } from '@/modules/employees/components/EmployeeInviteWizard'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'

export const Route = createFileRoute('/employees/')({
  validateSearch: (search: Record<string, unknown>): { invite?: boolean } => {
    if (search.invite === true || search.invite === 'true') {
      return { invite: true }
    }
    return {}
  },
  component: EmployeesDirectoryPage,
})

function EmployeesDirectoryPage() {
  const { t } = useTranslation()
  const searchParams = Route.useSearch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [search, setSearch] = React.useState('')
  const [isInviteOpen, setIsInviteOpen] = React.useState(Boolean(searchParams?.invite))

  React.useEffect(() => {
    if (searchParams?.invite) {
      setIsInviteOpen(true)
    }
  }, [searchParams?.invite])

  const handleOpenChange = (open: boolean) => {
    setIsInviteOpen(open)
    if (!open && searchParams?.invite) {
      navigate({
        to: '/employees',
        search: (prev: any) => {
          const next = { ...prev }
          delete next.invite
          return next
        },
        replace: true,
      })
    }
  }

  const { data, isLoading } = useQuery({
    queryKey: ['employees', search],
    queryFn: () => getEmployeesServerFn({ data: { search } }),
  })

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div>
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Users className="h-4 w-4" />
          </div>
          <h1 className="text-xl font-bold text-foreground tracking-tight">
            {t('employees.directoryTitle')}
          </h1>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          {t('employees.directorySubtitle')}
        </p>
      </div>

      <EmployeeListTable
        employees={data?.employees || []}
        isLoading={isLoading}
        onSearchChange={setSearch}
        onOpenInviteModal={() => handleOpenChange(true)}
      />

      <Dialog open={isInviteOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto border-border bg-card p-4 text-foreground sm:p-6">
          <DialogTitle className="sr-only">
            {t('employees.wizard.title', 'Invite Employee')}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t('employees.wizard.subtitle', 'Create and provision employee account')}
          </DialogDescription>
          <EmployeeInviteWizard
            isModal
            onClose={() => handleOpenChange(false)}
            onSuccess={() => {
              queryClient.invalidateQueries({ queryKey: ['employees'] })
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
