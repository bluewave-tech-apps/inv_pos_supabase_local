import { createFileRoute } from '@tanstack/react-router'
import { ResetPasswordForm } from '@/modules/auth/components/ResetPasswordForm'

export const Route = createFileRoute('/auth/reset-password')({
  component: ResetPasswordPage,
})

function ResetPasswordPage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center p-4">
      <ResetPasswordForm />
    </div>
  )
}

