import { createFileRoute, Link } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Store } from 'lucide-react'

export const Route = createFileRoute('/auth/register')({
  component: RegisterPage,
})

function RegisterPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <Card className="w-full max-w-md border-[#222d42] bg-[#111622]">
        <CardHeader className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-amber-400 text-slate-950 font-bold">
              <Store className="h-4 w-4" />
            </div>
            <CardTitle className="text-base font-bold text-white">
              Register New Store
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-slate-400">
            Create an enterprise store owner account and bootstrap operations.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Full Name</label>
            <Input type="text" placeholder="Jane Doe" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Store / Business Code</label>
            <Input type="text" placeholder="STORE-NYC-01" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Work Email</label>
            <Input type="email" placeholder="owner@business.com" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Password</label>
            <Input type="password" placeholder="••••••••" />
          </div>

          <Button className="w-full mt-2">Create Account</Button>

          <div className="text-center text-xs text-slate-500 pt-2">
            Already registered?{' '}
            <Link to="/auth/login" className="text-amber-400 hover:underline">
              Sign In
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
