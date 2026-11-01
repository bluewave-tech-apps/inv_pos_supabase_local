import { createFileRoute, Link } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ShieldCheck, LogIn } from 'lucide-react'

export const Route = createFileRoute('/auth/login')({
  component: LoginPage,
})

function LoginPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <Card className="w-full max-w-md border-[#222d42] bg-[#111622]">
        <CardHeader className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-amber-400 text-slate-950 font-bold">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <CardTitle className="text-base font-bold text-white">
              Operations Sign In
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-slate-400">
            Enter your credentials to access the inventory & POS terminal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300">Email Address</label>
            <Input
              type="email"
              placeholder="operator@inventory.local"
              defaultValue="admin@local.test"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-300">Password</label>
              <Link
                to="/auth/forgot-password"
                className="text-[11px] text-amber-400 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <Input type="password" placeholder="••••••••" defaultValue="secret123" />
          </div>

          <Button className="w-full flex items-center justify-center gap-2">
            <LogIn className="h-3.5 w-3.5" />
            Sign In to Terminal
          </Button>

          <div className="text-center text-xs text-slate-500">
            Don't have an account?{' '}
            <Link to="/auth/register" className="text-amber-400 hover:underline">
              Register store
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
