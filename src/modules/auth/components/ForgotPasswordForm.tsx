/**
 * Forgot Password Form Component
 * Feature: 003-auth-rbac-system
 * @module modules/auth/components/ForgotPasswordForm
 */

import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { KeyRound, ArrowLeft, CheckCircle2, Loader2, AlertCircle, Timer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useRateLimitCooldown } from '@/hooks/useRateLimit'
import { useRateLimitStore } from '@/stores/rate-limit.store'
import { forgotPasswordSchema, type ForgotPasswordInput } from '../schemas/auth.schema'
import { useAuth } from '../hooks/useAuth'

export function ForgotPasswordForm() {
  const { t } = useTranslation()
  const [submitted, setSubmitted] = useState(false)
  const [serverMessage, setServerMessage] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const { forgotPassword } = useAuth()
  const cooldown = useRateLimitCooldown('auth:forgot-password')

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = async (data: ForgotPasswordInput) => {
    if (cooldown.isLimited) return
    setServerError(null)
    const result = await forgotPassword(data)
    if (
      result &&
      typeof result === 'object' &&
      'rateLimited' in result &&
      (result as { rateLimited?: boolean }).rateLimited
    ) {
      setServerError(
        result.message ||
          'Too many password recovery requests. Please wait before trying again.',
      )
      return
    }
    // Brief 3s client-side guard to prevent accidental double-dispatch
    useRateLimitStore.getState().setScopedCooldown('auth:forgot-password', 3)
    setServerMessage(result.message || 'If an account exists, a recovery link has been dispatched.')
    setSubmitted(true)
  }

  return (
    <Card className="w-full max-w-md rounded-[18px] border-border bg-card text-foreground">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary-text border border-primary/20">
            <KeyRound className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="apple-display text-lg font-semibold text-foreground">
              Password Recovery
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-muted-foreground">
          Enter your registered work email to receive a secure recovery link.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {submitted ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-[11px] border border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] p-3.5 text-xs text-[var(--status-emerald-text)]">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Recovery Request Dispatched</p>
                <p className="mt-1 text-foreground/85 leading-relaxed">{serverMessage}</p>
              </div>
            </div>

            <Link to="/auth/login" className="block w-full">
              <Button variant="outline" className="w-full">
                <ArrowLeft className="me-2 h-4 w-4" />
                Return to Sign In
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
              <div className="flex items-start gap-2 rounded-[11px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-xs text-[var(--status-rose-text)]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <div>{serverError}</div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Registered Email Address</label>
              <Input
                type="email"
                placeholder="operator@company.com"
                {...register('email')}
              />
              {errors.email && (
                <p className="text-[11px] text-[var(--status-rose-text)] font-medium">{errors.email.message}</p>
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
                  Dispatching Recovery Email...
                </>
              ) : (
                'Send Recovery Link'
              )}
            </Button>

            <div className="pt-2 text-center text-xs text-muted-foreground">
              Remembered your credentials?{' '}
              <Link to="/auth/login" className="font-medium text-primary-text hover:underline">
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

