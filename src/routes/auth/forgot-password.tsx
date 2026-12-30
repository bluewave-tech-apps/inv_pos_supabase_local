import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ForgotPasswordForm } from '@/modules/auth/components/ForgotPasswordForm'

export const Route = createFileRoute('/auth/forgot-password')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('auth:seo.forgotPasswordTitle', 'Password Recovery | Enterprise POS & Inventory'),
      description: i18n.t(
        'auth:seo.forgotPasswordDesc',
        'Request a secure password recovery link for your registered corporate account.',
      ),
    }),
  }),
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  return (
    <div className="flex min-h-[75dvh] items-center justify-center p-4">
      <ForgotPasswordForm />
    </div>
  )
}
