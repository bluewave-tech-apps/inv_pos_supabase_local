/**
 * Reset Password Form Component
 * Feature: 003-auth-rbac-system
 * @module modules/auth/components/ResetPasswordForm
 */

import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { Lock, Eye, EyeOff, CheckCircle2, AlertCircle, Loader2, Timer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useRateLimitCooldown } from '@/hooks/useRateLimit'
import { resetPasswordSchema, type ResetPasswordInput } from '../schemas/auth.schema'
import { useAuth } from '../hooks/useAuth'

export function ResetPasswordForm() {
  const { t } = useTranslation()
  const [showPassword, setShowPassword] = useState(false)
  const [success, setSuccess] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const { resetPassword } = useAuth()
  const navigate = useNavigate()
  const cooldown = useRateLimitCooldown('auth:reset-password')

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
    if (cooldown.isLimited) return
    setServerError(null)
    const result = await resetPassword(data)
    if (result.success) {
      setSuccess(true)
      setTimeout(() => {
        navigate({ to: '/auth/login' })
      }, 3000)
    } else if (
      !(
        typeof result === 'object' &&
        'rateLimited' in result &&
        (result as { rateLimited?: boolean }).rateLimited
      )
    ) {
      setServerError(result.message || 'Failed to update password. Session may have expired.')
    }
  }

  return (
    <Card className="w-full max-w-md rounded-[18px] border-border bg-card text-foreground">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary-text border border-primary/20">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="apple-display text-lg font-semibold text-foreground">
              Create New Password
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-muted-foreground">
          Enter a strong password (minimum 8 characters) for your enterprise account.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {success ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-[11px] border border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] p-3.5 text-xs text-[var(--status-emerald-text)]">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Password Updated Successfully</p>
                <p className="mt-1 text-foreground/85">
                  Your credentials have been securely updated. Redirecting to login in 3 seconds...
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
            {cooldown.isLimited && (
              <div className="flex items-start gap-2.5 rounded-[11px] border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] p-3 text-xs text-[var(--status-amber-text)]">
                <Timer className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    {t('rateLimit.authLockedTitle', 'Too many attempts')}
                  </p>
                  <p className="mt-0.5 opacity-90">
                    {t('rateLimit.authLockedCountdown', {
                      countdown: cooldown.formattedCountdown,
                      defaultValue: `Please wait ${cooldown.formattedCountdown} before trying again.`,
                    })}
                  </p>
                </div>
              </div>
            )}

            {serverError && !cooldown.isLimited && (
              <div className="flex items-start gap-2.5 rounded-[11px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-xs text-[var(--status-rose-text)]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>{serverError}</div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">New Password</label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  className="pe-10"
                  {...register('newPassword')}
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
              {errors.newPassword && (
                <p className="text-[11px] text-[var(--status-rose-text)] font-medium">{errors.newPassword.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Confirm New Password</label>
              <Input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••••••"
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p className="text-[11px] text-[var(--status-rose-text)] font-medium">{errors.confirmPassword.message}</p>
              )}
            </div>

            <Button
              type="submit"
              disabled={isSubmitting || cooldown.isLimited}
              className="w-full mt-2"
            >
              {cooldown.isLimited ? (
                <>
                  <Timer className="me-2 h-4 w-4" />
                  {t('rateLimit.waitButtonLabel', {
                    countdown: cooldown.formattedCountdown,
                    defaultValue: `Wait ${cooldown.formattedCountdown}`,
                  })}
                </>
              ) : isSubmitting ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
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

