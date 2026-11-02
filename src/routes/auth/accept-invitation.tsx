import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { AcceptInvitationForm } from '@/modules/auth/components/AcceptInvitationForm'

export const Route = createFileRoute('/auth/accept-invitation')({
  component: AcceptInvitationPage,
})

function AcceptInvitationPage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center p-4">
      <AcceptInvitationForm initialToken="active-token" />
    </div>
  )
}

