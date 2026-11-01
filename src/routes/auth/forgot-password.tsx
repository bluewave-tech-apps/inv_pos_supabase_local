import { createFileRoute, Link } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { KeyRound } from 'lucide-react'

export const Route = createFileRoute('/auth/forgot-password')({
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <Card className="w-full max-w-md border-[#222d42] bg-[#111622]">
        <CardHeader className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-amber-400 text-slate-950 font-bold">
              <KeyRound className="h-4 w-4" />
            </div>
            <CardTitle className="text-base font-bold text-white">
              Reset Password
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-slate-400">
            Send password recovery instructions to your registered email.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300">Registered Email</label>
            <Input type="email" placeholder="operator@inventory.local" />
          </div>

          <Button className="w-full">Send Recovery Link</Button>

          <div className="text-center text-xs text-slate-500">
            Remembered credentials?{' '}
            <Link to="/auth/login" className="text-amber-400 hover:underline">
              Back to Login
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
