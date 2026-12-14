/**
 * Forgot Password Form Component
 * Feature: 003-auth-rbac-system
 * @module modules/auth/components/ForgotPasswordForm
 */

import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Loader2, Timer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useRateLimitCooldown } from '@/hooks/useRateLimit'
import { useRateLimitStore } from '@/stores/rate-limit.store'
import { useAuth } from '../hooks/useAuth'
import {
  createForgotPasswordSchema,
  translateAuthServerError,
  type ForgotPasswordInput,
} from '../schemas/auth.schema'

export function ForgotPasswordForm() {
  const { t, i18n } = useTranslation(['auth', 'translation'])
  const [submitted, setSubmitted] = useState(false)
  const [serverMessage, setServerMessage] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const { forgotPassword } = useAuth()
  const cooldown = useRateLimitCooldown('auth:forgot-password')

  const schema = useMemo(() => createForgotPasswordSchema((key) => t(key)), [t, i18n.language])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(schema),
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
        translateAuthServerError(
          result.message,
          (key) => t(key),
          'auth:recovery.rateLimitFallback',
        ),
      )
      return
    }
    // Brief 3s client-side guard to prevent accidental double-dispatch
    useRateLimitStore.getState().setScopedCooldown('auth:forgot-password', 3)
    setServerMessage(t('auth:recovery.defaultMessage'))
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
              {t('auth:recovery.pageTitle')}
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-muted-foreground">
          {t('auth:recovery.workEmailDescription')}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {submitted ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-[11px] border border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] p-3.5 text-xs text-[var(--status-emerald-text)]">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">{t('auth:recovery.dispatchedTitle')}</p>
                <p className="mt-1 text-foreground/85 leading-relaxed">{serverMessage}</p>
              </div>
            </div>

            <Link to="/auth/login" className="block w-full">
              <Button variant="outline" className="w-full">
                <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" />
                {t('auth:recovery.returnToLogin')}
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {cooldown.isLimited && (
              <div className="flex items-start gap-2.5 rounded-[11px] border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] p-3 text-xs text-[var(--status-amber-text)]">
                <Timer className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{t('translation:rateLimit.authLockedTitle')}</p>
                  <p className="mt-0.5 opacity-90">
                    {t('translation:rateLimit.authLockedCountdown', {
                      countdown: cooldown.formattedCountdown,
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
              <label htmlFor="recovery-email" className="text-xs font-semibold text-foreground">
                {t('auth:recovery.emailLabel')}
              </label>
              <Input
                id="recovery-email"
                type="email"
                dir="ltr"
                placeholder={t('auth:recovery.emailPlaceholder')}
                {...register('email')}
              />
              {errors.email && (
                <p className="text-[11px] text-[var(--status-rose-text)] font-medium">
                  {errors.email.message}
                </p>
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
                  {t('translation:rateLimit.waitButtonLabel', {
                    countdown: cooldown.formattedCountdown,
                  })}
                </>
              ) : isSubmitting ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  {t('auth:recovery.sending')}
                </>
              ) : (
                t('auth:recovery.submitButton')
              )}
            </Button>

            <div className="pt-2 text-center text-xs text-muted-foreground">
              {t('auth:recovery.rememberedPrompt')}{' '}
              <Link to="/auth/login" className="font-medium text-primary-text hover:underline">
                {t('auth:recovery.backToLogin')}
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}
