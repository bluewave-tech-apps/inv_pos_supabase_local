/**
 * Reset Password Form Component
 * Feature: 003-auth-rbac-system
 * @module modules/auth/components/ResetPasswordForm
 */

import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { AlertCircle, Check, CheckCircle2, Eye, EyeOff, Loader2, Lock, Timer } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useRateLimitCooldown } from '@/hooks/useRateLimit'
import { useAuth } from '../hooks/useAuth'
import {
  createResetPasswordSchema,
  translateAuthServerError,
  type ResetPasswordInput,
} from '../schemas/auth.schema'

export function ResetPasswordForm({ initialError = null }: { initialError?: string | null } = {}) {
  const { t } = useTranslation(['auth', 'translation'])
  const [showPassword, setShowPassword] = useState(false)
  const [success, setSuccess] = useState(false)
  const [serverError, setServerError] = useState<string | null>(initialError)
  const { resetPassword } = useAuth()
  const navigate = useNavigate()
  const cooldown = useRateLimitCooldown('auth:reset-password')
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current)
    }
  }, [])

  const schema = useMemo(() => createResetPasswordSchema((key) => t(key)), [t])

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      newPassword: '',
      confirmPassword: '',
    },
  })

  const currentPassword = watch('newPassword') || ''
  const strengthChecks = [
    { key: 'auth:firstLogin.reqLength', met: currentPassword.length >= 8 },
    { key: 'auth:firstLogin.reqUppercase', met: /[A-Z]/.test(currentPassword) },
    { key: 'auth:firstLogin.reqLowercase', met: /[a-z]/.test(currentPassword) },
    { key: 'auth:firstLogin.reqNumber', met: /[0-9]/.test(currentPassword) },
    { key: 'auth:firstLogin.reqSpecial', met: /[^A-Za-z0-9]/.test(currentPassword) },
  ]

  const onSubmit = async (data: ResetPasswordInput) => {
    if (cooldown.isLimited) return
    setServerError(null)
    const result = await resetPassword(data)
    if (result.success) {
      setSuccess(true)
      redirectTimerRef.current = setTimeout(() => {
        void navigate({ to: '/auth/login' })
      }, 3000)
    } else if (
      !(
        typeof result === 'object' &&
        'rateLimited' in result &&
        (result as { rateLimited?: boolean }).rateLimited
      )
    ) {
      setServerError(
        translateAuthServerError(
          result.message,
          (key) => t(key),
          'auth:resetPassword.errorFallback',
        ),
      )
    }
  }

  return (
    <Card className="w-full max-w-md rounded-[18px] border-border bg-card text-foreground">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary-text border border-primary/20">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <CardTitle as="h1" className="apple-display text-lg font-semibold text-foreground">
              {t('auth:resetPassword.title')}
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-muted-foreground">
          {t('auth:resetPassword.description')}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {success ? (
          <div className="space-y-4">
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-3 rounded-[11px] border border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] p-3.5 text-xs text-[var(--status-emerald-text)]"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">{t('auth:resetPassword.successTitle')}</p>
                <p className="mt-1 text-foreground/85">{t('auth:resetPassword.successDesc')}</p>
              </div>
            </div>

            <Button asChild className="w-full">
              <Link to="/auth/login">{t('auth:resetPassword.proceedToSignIn')}</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            {cooldown.isLimited && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-start gap-2.5 rounded-[11px] border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] p-3 text-xs text-[var(--status-amber-text)]"
              >
                <Timer className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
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
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[11px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-xs text-[var(--status-rose-text)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>{serverError}</div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="reset-new-password" className="text-xs sm:text-sm font-semibold text-foreground">
                {t('auth:resetPassword.newPasswordLabel')}
              </label>
              <div className="relative">
                <Input
                  id="reset-new-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="new-password"
                  aria-invalid={Boolean(errors.newPassword) || undefined}
                  aria-describedby={errors.newPassword ? 'reset-new-password-error' : 'reset-password-reqs'}
                  placeholder={t('auth:resetPassword.passwordPlaceholder')}
                  className="pe-11"
                  {...register('newPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-pressed={showPassword}
                  aria-label={
                    showPassword
                      ? t('auth:resetPassword.hidePassword')
                      : t('auth:resetPassword.showPassword')
                  }
                  className="absolute end-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
              {errors.newPassword && (
                <p id="reset-new-password-error" role="alert" className="text-[11px] text-[var(--status-rose-text)] font-medium">
                  {errors.newPassword.message}
                </p>
              )}
            </div>

            <div id="reset-password-reqs" className="rounded-[11px] border border-border bg-surface-subtle p-3 space-y-1.5">
              <p className="text-[11px] font-semibold text-foreground">
                {t('auth:firstLogin.strengthRequirements')}
              </p>
              <ul className="space-y-1">
                {strengthChecks.map((check) => (
                  <li
                    key={check.key}
                    className={`flex items-center gap-1.5 text-[11px] ${
                      check.met ? 'text-[var(--status-emerald-text)]' : 'text-muted-foreground'
                    }`}
                  >
                    <Check className={`h-3 w-3 shrink-0 ${check.met ? 'opacity-100' : 'opacity-30'}`} aria-hidden="true" />
                    <span className="sr-only">{check.met ? '✓ ' : '✗ '}</span>
                    <span>{t(check.key)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reset-confirm-password"
                className="text-xs sm:text-sm font-semibold text-foreground"
              >
                {t('auth:resetPassword.confirmPasswordLabel')}
              </label>
              <Input
                id="reset-confirm-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword) || undefined}
                aria-describedby={errors.confirmPassword ? 'reset-confirm-password-error' : undefined}
                placeholder={t('auth:resetPassword.passwordPlaceholder')}
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p id="reset-confirm-password-error" role="alert" className="text-[11px] text-[var(--status-rose-text)] font-medium">
                  {errors.confirmPassword.message}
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
                  <Timer className="me-2 h-4 w-4" aria-hidden="true" />
                  {t('translation:rateLimit.waitButtonLabel', {
                    countdown: cooldown.formattedCountdown,
                  })}
                </>
              ) : isSubmitting ? (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  {t('auth:resetPassword.updating')}
                </>
              ) : (
                t('auth:resetPassword.submitButton')
              )}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  )
}
