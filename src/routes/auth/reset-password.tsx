import { createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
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

  useEffect(() => {
    let cancelled = false

    async function hydrateRecoverySession() {
      if (code) {
        await supabase.auth.exchangeCodeForSession(code).catch(() => {})
        return
      }
      if (token_hash && type === 'recovery') {
        await supabase.auth
          .verifyOtp({
            token_hash,
            type: 'recovery',
          })
          .catch(() => {})
        return
      }
      if (typeof window !== 'undefined' && window.location.hash) {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
        const accessToken = hashParams.get('access_token')
        const refreshToken = hashParams.get('refresh_token')
        if (accessToken && refreshToken && !cancelled) {
          await supabase.auth
            .setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            })
            .catch(() => {})
        }
      }
    }

    void hydrateRecoverySession()
    return () => {
      cancelled = true
    }
  }, [code, token_hash, type])

  return (
    <div className="flex min-h-[75vh] items-center justify-center p-4">
      <ResetPasswordForm />
    </div>
  )
}
