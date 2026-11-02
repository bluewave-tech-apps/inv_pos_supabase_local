/**
 * Accept Invitation Form Component
 * Feature: 003-auth-rbac-system
 * @module modules/auth/components/AcceptInvitationForm
 */

import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { CheckCircle2, Lock, Eye, EyeOff, AlertCircle, Loader2, UserCheck } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { acceptInvitationFormSchema, type AcceptInvitationFormInput } from '@/modules/employees/schemas/employee.schema'
import { supabase } from '@/lib/supabase/client'

interface AcceptInvitationFormProps {
  initialToken?: string
  invitedEmail?: string
}

export function AcceptInvitationForm({ initialToken = '', invitedEmail = '' }: AcceptInvitationFormProps) {
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSuccess, setIsSuccess] = useState(false)
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AcceptInvitationFormInput>({
    resolver: zodResolver(acceptInvitationFormSchema),
    defaultValues: {
      token: initialToken,
      password: '',
      confirmPassword: '',
    },
  })

  const onSubmit = async (data: AcceptInvitationFormInput) => {
    setServerError(null)

    try {
      // 1. Update user password in Supabase Auth session
      const { error: updateError } = await supabase.auth.updateUser({
        password: data.password,
      })

      if (updateError) {
        setServerError(updateError.message)
        return
      }

      setIsSuccess(true)
      setTimeout(() => {
        navigate({ to: '/auth/login' as any })
      }, 2500)
    } catch (err: any) {
      setServerError(err.message || 'Failed to complete invitation acceptance')
    }
  }

  return (
    <Card className="w-full max-w-md border-[#222d42] bg-[#111622] text-slate-100 shadow-2xl">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <UserCheck className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-lg font-bold text-white tracking-tight">
              Accept Staff Invitation
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-slate-400">
          Set your permanent corporate password to activate your staff profile.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {isSuccess ? (
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-4 text-xs text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
              <div>
                <p className="font-semibold text-emerald-200">Account Activated Successfully</p>
                <p className="mt-1 text-slate-300">
                  Your identity is now linked to your employee profile. Redirecting to sign in...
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

            {invitedEmail && (
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 text-xs text-slate-400">
                Invited Email: <span className="text-white font-medium">{invitedEmail}</span>
              </div>
            )}

            <input type="hidden" {...register('token')} />

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Set Permanent Password</label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  className="border-slate-800 bg-slate-900/80 pr-10 text-white placeholder:text-slate-500 focus:border-amber-400"
                  {...register('password')}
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
              {errors.password && (
                <p className="text-[11px] text-red-400 font-medium">{errors.password.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Confirm Password</label>
              <Input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••••••"
                className="border-slate-800 bg-slate-900/80 text-white placeholder:text-slate-500 focus:border-amber-400"
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p className="text-[11px] text-red-400 font-medium">
                  {errors.confirmPassword.message}
                </p>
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
                  Activating Account...
                </>
              ) : (
                'Activate Staff Account'
              )}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

