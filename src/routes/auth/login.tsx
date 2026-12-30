import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { LoginForm } from '@/modules/auth/components/LoginForm'

function sanitizeRedirectPath(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/'
  return trimmed
}

export const Route = createFileRoute('/auth/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const redirect = sanitizeRedirectPath(search.redirect)
    return redirect ? { redirect } : {}
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('auth:seo.loginTitle', 'Sign In | Enterprise POS & Inventory'),
      description: i18n.t(
        'auth:seo.loginDesc',
        'Sign in with your authorized corporate credentials to access the enterprise inventory and POS terminal.',
      ),
    }),
  }),
  component: LoginPage,
})

function LoginPage() {
  const { redirect } = Route.useSearch()
  return (
    <div className="flex min-h-[75dvh] items-center justify-center p-4">
      <LoginForm redirectTo={redirect ?? '/'} />
    </div>
  )
}
