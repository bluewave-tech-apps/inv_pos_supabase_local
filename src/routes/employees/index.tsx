import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Users } from 'lucide-react'
import { getEmployeesServerFn } from '@/modules/employees/api/employees.server'
import { EmployeeListTable } from '@/modules/employees/components/EmployeeListTable'

export const Route = createFileRoute('/employees/')({
  component: EmployeesDirectoryPage,
})

function EmployeesDirectoryPage() {
  const [search, setSearch] = React.useState('')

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
          <h1 className="text-xl font-bold text-white tracking-tight">Staff & Employee Directory</h1>
        </div>
        <p className="text-xs text-slate-400 mt-1">
          Manage corporate employee profiles, auth identity links, and branch assignments.
        </p>
      </div>

      <EmployeeListTable
        employees={data?.employees || []}
        isLoading={isLoading}
        onSearchChange={setSearch}
      />
    </div>
  )
}

