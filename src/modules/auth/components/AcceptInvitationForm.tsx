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
    <Card className="w-full max-w-md rounded-[18px] border-border bg-card text-foreground">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary-text border border-primary/20">
            <UserCheck className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="apple-display text-lg font-semibold text-foreground">
              Accept Staff Invitation
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-muted-foreground">
          Set your permanent corporate password to activate your staff profile.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {isSuccess ? (
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-3 rounded-[11px] border border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] p-4 text-xs text-[var(--status-emerald-text)]">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Account Activated Successfully</p>
                <p className="mt-1 text-foreground/85">
                  Your identity is now linked to your employee profile. Redirecting to sign in...
                </p>
              </div>
            </div>

            <Link to="/auth/login" className="block w-full">
              <Button className="w-full">
                Proceed to Sign In
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {serverError && (
              <div className="flex items-start gap-2.5 rounded-[11px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-xs text-[var(--status-rose-text)]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>{serverError}</div>
              </div>
            )}

            {invitedEmail && (
              <div className="rounded-[11px] border border-border bg-surface-subtle p-2.5 text-xs text-muted-foreground">
                Invited Email: <span className="text-foreground font-medium">{invitedEmail}</span>
              </div>
            )}

            <input type="hidden" {...register('token')} />

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Set Permanent Password</label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  className="pe-10"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-[11px] text-[var(--status-rose-text)] font-medium">{errors.password.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Confirm Password</label>
              <Input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••••••"
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p className="text-[11px] text-[var(--status-rose-text)] font-medium">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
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

