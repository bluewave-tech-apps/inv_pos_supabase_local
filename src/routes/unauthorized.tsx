import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { AccessDeniedNotice } from '@/modules/rbac/components/PermissionGate'

export const Route = createFileRoute('/unauthorized')({
  component: UnauthorizedPage,
})

function UnauthorizedPage() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <AccessDeniedNotice
        message="You do not have the required permissions or assigned operational scope to access this section."
      />
    </div>
  )
}

