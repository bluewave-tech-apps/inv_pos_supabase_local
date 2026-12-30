/**
 * Production Login Form Component
 * Feature: 003-auth-rbac-system
 * @module modules/auth/components/LoginForm
 */

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { AlertCircle, Eye, EyeOff, Loader2, LogIn, ShieldCheck, Timer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useRateLimitCooldown } from '@/hooks/useRateLimit'
import { useAuth } from '../hooks/useAuth'
import { ROUTE_SESSION_QUERY_KEY } from '../utils/route-session-cache'
import {
  createLoginSchema,
  translateAuthServerError,
  type LoginInput,
} from '../schemas/auth.schema'

interface LoginFormProps {
  redirectTo?: string
}

export function LoginForm({ redirectTo = '/' }: LoginFormProps) {
  const { t, i18n } = useTranslation(['auth', 'translation'])
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const { login } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const loginCooldown = useRateLimitCooldown('auth:login')

  const schema = useMemo(() => createLoginSchema((key) => t(key)), [t])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: false,
    },
  })

  const onSubmit = async (data: LoginInput) => {
    if (loginCooldown.isLimited) return
    setServerError(null)
    const result = await login(data)
    if (result.success) {
      queryClient.removeQueries({ queryKey: ROUTE_SESSION_QUERY_KEY })
      const ctx = result.tenantContext
      if (ctx?.userType === 'system_admin' && !ctx.supportSession) {
        await navigate({ to: '/platform/tenants' as never })
        return
      }
      if (ctx && !ctx.access.canAccessApplication && ctx.access.redirectPath) {
        await navigate({ to: ctx.access.redirectPath as never })
        return
      }
      await navigate({ to: redirectTo as never })
    } else if (!result.rateLimited) {
      setServerError(
        translateAuthServerError(result.message, (key) => t(key), 'auth:login.errorFallback'),
      )
    }
  }

  return (
    <Card className="w-full max-w-md rounded-[18px] border-border bg-card text-foreground">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <CardTitle as="h1" className="apple-display text-lg font-semibold text-foreground">
              {t('auth:login.enterpriseTitle')}
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-muted-foreground">
          {t('auth:login.description')}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {loginCooldown.isLimited && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex items-start gap-2.5 rounded-[11px] border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] p-3 text-xs text-[var(--status-amber-text)]"
          >
            <Timer className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1">
              <p className="font-semibold">{t('translation:rateLimit.authLockedTitle')}</p>
              <p className="mt-0.5 opacity-90">
                {t('translation:rateLimit.authLockedCountdown', {
                  countdown: loginCooldown.formattedCountdown,
                })}
              </p>
            </div>
          </div>
        )}

        {serverError && !loginCooldown.isLimited && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-[11px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-xs text-[var(--status-rose-text)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1">{serverError}</div>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-xs sm:text-sm font-semibold text-foreground">
              {t('auth:login.emailLabel')}
            </label>
            <Input
              id="login-email"
              type="email"
              dir="ltr"
              autoComplete="email"
              aria-invalid={Boolean(errors.email) || undefined}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              placeholder={t('auth:login.emailPlaceholder')}
              {...register('email')}
            />
            {errors.email && (
              <p id="login-email-error" role="alert" className="text-[11px] text-[var(--status-rose-text)] font-medium">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="text-xs sm:text-sm font-semibold text-foreground">
                {t('auth:login.passwordLabel')}
              </label>
              <Link
                to="/auth/forgot-password"
                className="text-xs font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded transition-colors"
              >
                {t('auth:login.forgotPasswordShort')}
              </Link>
            </div>
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password) || undefined}
                aria-describedby={errors.password ? 'login-password-error' : undefined}
                placeholder={t('auth:login.passwordPlaceholder')}
                className="pe-11"
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-pressed={showPassword}
                aria-label={
                  showPassword ? t('auth:login.hidePassword') : t('auth:login.showPassword')
                }
                className="absolute end-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
            {errors.password && (
              <p id="login-password-error" role="alert" className="text-[11px] text-[var(--status-rose-text)] font-medium">
                {errors.password.message}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <input
              type="checkbox"
              id="rememberMe"
              className="relative h-4 w-4 rounded border-input bg-card accent-primary after:content-[''] after:absolute after:-inset-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              {...register('rememberMe')}
            />
            <label
              htmlFor="rememberMe"
              className="text-xs sm:text-sm text-muted-foreground select-none cursor-pointer"
            >
              {t('auth:login.rememberSession')}
            </label>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting || loginCooldown.isLimited}
            className="w-full mt-2"
          >
            {loginCooldown.isLimited ? (
              <>
                <Timer className="me-2 h-4 w-4" aria-hidden="true" />
                {t('translation:rateLimit.waitButtonLabel', {
                  countdown: loginCooldown.formattedCountdown,
                })}
              </>
            ) : isSubmitting ? (
              <>
                <Loader2 className="me-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                {t('auth:login.authenticating')}
              </>
            ) : (
              <>
                <LogIn className="me-2 h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                {t('auth:login.terminalSubmitButton')}
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
