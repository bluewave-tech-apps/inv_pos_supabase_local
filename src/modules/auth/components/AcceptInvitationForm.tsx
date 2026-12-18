/**
 * Accept Invitation Form Component
 * Feature: 003-auth-rbac-system
 * @module modules/auth/components/AcceptInvitationForm
 */

import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Timer,
  UserCheck,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useRateLimitCooldown } from '@/hooks/useRateLimit'
import { supabase } from '@/lib/supabase/client'
import { acceptInvitationServerFn } from '@/modules/employees/api/employees.server'
import {
  createAcceptInvitationSchema,
  translateAuthServerError,
  type AcceptInvitationInput,
} from '../schemas/auth.schema'

interface AcceptInvitationFormProps {
  initialToken?: string
  invitedEmail?: string
}

export function AcceptInvitationForm({
  initialToken = '',
  invitedEmail = '',
}: AcceptInvitationFormProps) {
  const { t, i18n } = useTranslation(['auth', 'translation'])
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSuccess, setIsSuccess] = useState(false)
  const [resolvedToken, setResolvedToken] = useState(initialToken)
  const [resolvedEmail, setResolvedEmail] = useState(invitedEmail)
  const navigate = useNavigate()
  const cooldown = useRateLimitCooldown('auth:accept-invitation')
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current)
    }
  }, [])

  const schema = useMemo(() => createAcceptInvitationSchema((key) => t(key)), [t])

  const {
    register,
    setValue,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AcceptInvitationInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      token: initialToken,
      password: '',
      confirmPassword: '',
    },
  })

  useEffect(() => {
    let active = true

    async function hydrateInvitationContext() {
      let tokenCandidate = initialToken.trim()
      let emailCandidate = invitedEmail.trim()

      if (typeof window !== 'undefined' && window.location.hash) {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
        const accessToken = hashParams.get('access_token')
        const refreshToken = hashParams.get('refresh_token')
        if (accessToken && refreshToken) {
          await supabase.auth
            .setSession({ access_token: accessToken, refresh_token: refreshToken })
            .catch(() => {})
        }
        if (!tokenCandidate) {
          tokenCandidate = hashParams.get('token') || accessToken || ''
        }
      }

      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!tokenCandidate && session?.access_token) {
        tokenCandidate = session.access_token
      }
      if (!emailCandidate && session?.user?.email) {
        emailCandidate = session.user.email
      }

      if (active) {
        setResolvedToken(tokenCandidate)
        setResolvedEmail(emailCandidate)
        setValue('token', tokenCandidate)
      }
    }

    void hydrateInvitationContext()
    return () => {
      active = false
    }
  }, [initialToken, invitedEmail, setValue])

  const currentPassword = watch('password') || ''
  const strengthChecks = [
    { key: 'auth:firstLogin.reqLength', met: currentPassword.length >= 8 },
    { key: 'auth:firstLogin.reqUppercase', met: /[A-Z]/.test(currentPassword) },
    { key: 'auth:firstLogin.reqLowercase', met: /[a-z]/.test(currentPassword) },
    { key: 'auth:firstLogin.reqNumber', met: /[0-9]/.test(currentPassword) },
    { key: 'auth:firstLogin.reqSpecial', met: /[^A-Za-z0-9]/.test(currentPassword) },
  ]

  const onSubmit = async (data: AcceptInvitationInput) => {
    if (cooldown.isLimited) return
    setServerError(null)

    if (!data.token || data.token === 'active-token') {
      setServerError(t('auth:acceptInvitation.missingTokenError'))
      return
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      const res = await acceptInvitationServerFn({
        data: {
          token: data.token,
          password: data.password,
          confirmPassword: data.confirmPassword,
        },
        ...(session?.access_token
          ? { headers: { Authorization: `Bearer ${session.access_token}` } }
          : {}),
      })

      if (!res.success) {
        setServerError(
          translateAuthServerError(
            res.message,
            (key) => t(key),
            'auth:acceptInvitation.errorFallback',
          ),
        )
        return
      }

      setIsSuccess(true)
      redirectTimerRef.current = setTimeout(() => {
        void navigate({ to: '/auth/login' as never })
      }, 2500)
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : undefined
      setServerError(
        translateAuthServerError(rawMsg, (key) => t(key), 'auth:acceptInvitation.errorFallback'),
      )
    }
  }

  return (
    <Card className="w-full max-w-md rounded-[18px] border-border bg-card text-foreground">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary-text border border-primary/20">
            <UserCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <CardTitle as="h1" className="apple-display text-lg font-semibold text-foreground">
              {t('auth:acceptInvitation.title')}
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-muted-foreground">
          {t('auth:acceptInvitation.description')}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {isSuccess ? (
          <div className="space-y-4 py-2">
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-3 rounded-[11px] border border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] p-4 text-xs text-[var(--status-emerald-text)]"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">{t('auth:acceptInvitation.successTitle')}</p>
                <p className="mt-1 text-foreground/85">{t('auth:acceptInvitation.successDesc')}</p>
              </div>
            </div>

            <Button asChild className="w-full">
              <Link to="/auth/login">{t('auth:acceptInvitation.proceedToSignIn')}</Link>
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

            {!resolvedToken && !serverError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[11px] border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] p-3 text-xs text-[var(--status-amber-text)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>{t('auth:acceptInvitation.missingTokenError')}</div>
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

            {resolvedEmail && (
              <div className="rounded-[11px] border border-border bg-surface-subtle p-2.5 text-xs text-muted-foreground">
                {t('auth:acceptInvitation.invitedEmailLabel')}{' '}
                <span className="text-foreground font-medium" dir="ltr">
                  {resolvedEmail}
                </span>
              </div>
            )}

            <input type="hidden" {...register('token')} />

            <div className="space-y-1.5">
              <label htmlFor="invite-password" className="text-xs sm:text-sm font-semibold text-foreground">
                {t('auth:acceptInvitation.passwordLabel')}
              </label>
              <div className="relative">
                <Input
                  id="invite-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="new-password"
                  aria-invalid={Boolean(errors.password) || undefined}
                  aria-describedby={errors.password ? 'invite-password-error' : 'invite-password-reqs'}
                  placeholder={t('auth:acceptInvitation.passwordPlaceholder')}
                  className="pe-11"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-pressed={showPassword}
                  aria-label={
                    showPassword
                      ? t('auth:acceptInvitation.hidePassword')
                      : t('auth:acceptInvitation.showPassword')
                  }
                  className="absolute end-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
              {errors.password && (
                <p id="invite-password-error" role="alert" className="text-[11px] text-[var(--status-rose-text)] font-medium">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div id="invite-password-reqs" className="rounded-[11px] border border-border bg-surface-subtle p-3 space-y-1.5">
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
                htmlFor="invite-confirm-password"
                className="text-xs sm:text-sm font-semibold text-foreground"
              >
                {t('auth:acceptInvitation.confirmPasswordLabel')}
              </label>
              <Input
                id="invite-confirm-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword) || undefined}
                aria-describedby={errors.confirmPassword ? 'invite-confirm-password-error' : undefined}
                placeholder={t('auth:acceptInvitation.passwordPlaceholder')}
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p id="invite-confirm-password-error" role="alert" className="text-[11px] text-[var(--status-rose-text)] font-medium">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              disabled={isSubmitting || cooldown.isLimited || !resolvedToken}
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
                  {t('auth:acceptInvitation.activating')}
                </>
              ) : (
                t('auth:acceptInvitation.submitButton')
              )}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  )
}
