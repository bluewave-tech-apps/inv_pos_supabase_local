/**
 * Reset Password Form Component
 * Feature: 003-auth-rbac-system
 * @module modules/auth/components/ResetPasswordForm
 */

import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { Lock, Eye, EyeOff, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { resetPasswordSchema, type ResetPasswordInput } from '../schemas/auth.schema'
import { useAuth } from '../hooks/useAuth'

export function ResetPasswordForm() {
  const [showPassword, setShowPassword] = useState(false)
  const [success, setSuccess] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const { resetPassword } = useAuth()
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      newPassword: '',
      confirmPassword: '',
    },
  })

  const onSubmit = async (data: ResetPasswordInput) => {
    setServerError(null)
    const result = await resetPassword(data)
    if (result.success) {
      setSuccess(true)
      setTimeout(() => {
        navigate({ to: '/auth/login' })
      }, 3000)
    } else {
      setServerError(result.message || 'Failed to update password. Session may have expired.')
    }
  }

  return (
    <Card className="w-full max-w-md border-[#222d42] bg-[#111622] text-slate-100 shadow-2xl">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-lg font-bold text-white tracking-tight">
              Create New Password
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-slate-400">
          Enter a strong password (minimum 8 characters) for your enterprise account.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {success ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-3.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <p className="font-semibold text-emerald-200">Password Updated Successfully</p>
                <p className="mt-1 text-slate-300">
                  Your credentials have been securely updated. Redirecting to login in 3 seconds...
                </p>
              </div>
            </div>

            <Link to="/auth/login" className="block w-full">
              <Button className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold">
                Proceed to Sign In
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {serverError && (
              <div className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                <div>{serverError}</div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">New Password</label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  className="border-slate-800 bg-slate-900/80 pr-10 text-white placeholder:text-slate-500 focus:border-amber-400"
                  {...register('newPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.newPassword && (
                <p className="text-[11px] text-red-400 font-medium">{errors.newPassword.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Confirm New Password</label>
              <Input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••••••"
                className="border-slate-800 bg-slate-900/80 text-white placeholder:text-slate-500 focus:border-amber-400"
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p className="text-[11px] text-red-400 font-medium">{errors.confirmPassword.message}</p>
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
                  Updating Password...
                </>
              ) : (
                'Save New Password'
              )}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

