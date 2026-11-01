import { createFileRoute } from '@tanstack/react-router'
import { ForgotPasswordForm } from '@/modules/auth/components/ForgotPasswordForm'

export const Route = createFileRoute('/auth/forgot-password')({
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center p-4">
      <ForgotPasswordForm />
    </div>
  )
}
