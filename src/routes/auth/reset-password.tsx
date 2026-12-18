import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { supabase } from '@/lib/supabase/client'
import { ResetPasswordForm } from '@/modules/auth/components/ResetPasswordForm'

export const Route = createFileRoute('/auth/reset-password')({
  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search.code === 'string' ? search.code : undefined,
    token_hash: typeof search.token_hash === 'string' ? search.token_hash : undefined,
    type: typeof search.type === 'string' ? search.type : undefined,
  }),
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('auth:seo.resetPasswordTitle', 'Reset Password | Enterprise POS & Inventory'),
      description: i18n.t(
        'auth:seo.resetPasswordDesc',
        'Set a strong new password for your enterprise inventory and POS account.',
      ),
    }),
  }),
  component: ResetPasswordPage,
})

function ResetPasswordPage() {
  const { code, token_hash, type } = Route.useSearch()
  const [isHydrating, setIsHydrating] = useState(Boolean(code || (token_hash && type === 'recovery')))
  const [recoveryError, setRecoveryError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function hydrateRecoverySession() {
      try {
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code)
          if (error && !cancelled) setRecoveryError(error.message)
          return
        }
        if (token_hash && type === 'recovery') {
          const { error } = await supabase.auth.verifyOtp({
            token_hash,
            type: 'recovery',
          })
          if (error && !cancelled) setRecoveryError(error.message)
          return
        }
        if (typeof window !== 'undefined' && window.location.hash) {
          const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
          const accessToken = hashParams.get('access_token')
          const refreshToken = hashParams.get('refresh_token')
          if (accessToken && refreshToken && !cancelled) {
            const { error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            })
            if (error && !cancelled) setRecoveryError(error.message)
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setRecoveryError(err instanceof Error ? err.message : 'Invalid or expired recovery link.')
        }
      } finally {
        if (!cancelled) setIsHydrating(false)
      }
    }

    void hydrateRecoverySession()
    return () => {
      cancelled = true
    }
  }, [code, token_hash, type])

  return (
    <div className="flex min-h-[75dvh] items-center justify-center p-4">
      {isHydrating ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-[18px] border border-border bg-card px-6 py-5 text-sm text-muted-foreground"
        >
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />
          <span>{i18n.t('common.loading', 'Loading...')}</span>
        </div>
      ) : (
        <ResetPasswordForm initialError={recoveryError} />
      )}
    </div>
  )
}
