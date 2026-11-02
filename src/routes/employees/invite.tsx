import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { EmployeeInviteWizard } from '@/modules/employees/components/EmployeeInviteWizard'

export const Route = createFileRoute('/employees/invite')({
  component: EmployeeInvitePage,
})

function EmployeeInvitePage() {
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <EmployeeInviteWizard />
    </div>
  )
}

