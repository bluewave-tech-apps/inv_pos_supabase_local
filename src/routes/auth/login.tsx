import { createFileRoute } from '@tanstack/react-router'
import { LoginForm } from '@/modules/auth/components/LoginForm'

export const Route = createFileRoute('/auth/login')({
  component: LoginPage,
})

function LoginPage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center p-4">
      <LoginForm redirectTo="/" />
    </div>
  )
}
