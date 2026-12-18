import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { AcceptInvitationForm } from '@/modules/auth/components/AcceptInvitationForm'

export const Route = createFileRoute('/auth/accept-invitation')({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === 'string' ? search.token : '',
    email: typeof search.email === 'string' ? search.email : '',
  }),
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t(
        'auth:seo.acceptInvitationTitle',
        'Accept Staff Invitation | Enterprise POS & Inventory',
      ),
      description: i18n.t(
        'auth:seo.acceptInvitationDesc',
        'Activate your staff profile and configure a permanent corporate password.',
      ),
    }),
  }),
  component: AcceptInvitationPage,
})

function AcceptInvitationPage() {
  const { token, email } = Route.useSearch()
  return (
    <div className="flex min-h-[75dvh] items-center justify-center p-4">
      <AcceptInvitationForm initialToken={token} invitedEmail={email} />
    </div>
  )
}
