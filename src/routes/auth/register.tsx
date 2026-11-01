import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ShieldAlert, ShieldCheck, ArrowRight, Loader2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { registerSchema, type RegisterInput } from '@/modules/auth/schemas/auth.schema'
import { registerServerFn } from '@/modules/auth/api/auth.server'

export const Route = createFileRoute('/auth/register')({
  component: RegisterPage,
})

function RegisterPage() {
  const [isQuarantined, setIsQuarantined] = useState(false)
  const [serverMessage, setServerMessage] = useState('')

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  })

  const onSubmit = async (data: RegisterInput) => {
    const res = await registerServerFn({ data })
    if (res.success) {
      setServerMessage(res.message)
      setIsQuarantined(true)
    }
  }

  return (
    <div className="flex min-h-[75vh] items-center justify-center p-4">
      <Card className="w-full max-w-md border-[#222d42] bg-[#111622] text-slate-100 shadow-2xl">
        <CardHeader className="space-y-1.5 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-lg font-bold text-white tracking-tight">
                Enterprise Account Request
              </CardTitle>
            </div>
          </div>
          <CardDescription className="text-xs text-slate-400">
            Submit a staff account request. Public registrations have 0 privileges until linked.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {isQuarantined ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-amber-500/30 bg-amber-950/30 p-4 text-xs text-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <ShieldCheck className="h-4 w-4 text-amber-400" />
                  Account Quarantined Pending Approval
                </div>
                <p className="text-slate-300 leading-relaxed">{serverMessage}</p>
                <p className="text-slate-400 text-[11px]">
                  Please contact your company administrator to assign your reporting branch and operational roles.
                </p>
              </div>

              <Link to="/auth/login" className="block w-full">
                <Button className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold">
                  Return to Sign In
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Full Name</label>
                <Input
                  placeholder="Marcus Vance"
                  className="border-slate-800 bg-slate-900/80 text-white"
                  {...register('fullName')}
                />
                {errors.fullName && (
                  <p className="text-[11px] text-red-400">{errors.fullName.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Corporate Email</label>
                <Input
                  type="email"
                  placeholder="marcus.vance@company.com"
                  className="border-slate-800 bg-slate-900/80 text-white"
                  {...register('email')}
                />
                {errors.email && (
                  <p className="text-[11px] text-red-400">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Password</label>
                <Input
                  type="password"
                  placeholder="••••••••••••"
                  className="border-slate-800 bg-slate-900/80 text-white"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="text-[11px] text-red-400">{errors.password.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Confirm Password</label>
                <Input
                  type="password"
                  placeholder="••••••••••••"
                  className="border-slate-800 bg-slate-900/80 text-white"
                  {...register('confirmPassword')}
                />
                {errors.confirmPassword && (
                  <p className="text-[11px] text-red-400">{errors.confirmPassword.message}</p>
                )}
              </div>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-all mt-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Submitting Request...
                  </>
                ) : (
                  'Request Access'
                )}
              </Button>

              <div className="text-center text-xs text-slate-500 pt-2">
                Already registered?{' '}
                <Link to="/auth/login" className="text-amber-400 hover:underline">
                  Sign In
                </Link>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
