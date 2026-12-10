import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ShieldAlert, LogOut, ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useTenantContext } from '@/modules/tenant-context/components/TenantContextProvider'

export const Route = createFileRoute('/unauthorized')({
  component: UnauthorizedPage,
})

function UnauthorizedPage() {
  const { t } = useTranslation('tenant')
  const navigate = useNavigate()
  const { logout } = useAuth()
  const { tenantContext } = useTenantContext()

  const isMissingTenant =
    tenantContext?.access.decisionCode === 'TENANT_NOT_FOUND'

  const handleSignOut = async () => {
    await logout()
    if (typeof window !== 'undefined') {
      window.location.replace('/auth/login')
      return
    }
    void navigate({ to: '/auth/login' })
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <Card className="w-full max-w-lg rounded-[20px] border-border bg-card shadow-none">
        <CardHeader className="space-y-2">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-1 text-xs font-semibold text-[var(--status-rose-text)]">
            <ShieldAlert className="h-3.5 w-3.5" />
            {t('statusPages.unauthorized.badge')}
          </span>
          <CardTitle className="apple-display text-xl font-semibold text-foreground">
            {isMissingTenant
              ? t('statusPages.unauthorized.noTenantTitle')
              : t('statusPages.unauthorized.title')}
          </CardTitle>
          <CardDescription className="text-sm leading-relaxed text-muted-foreground">
            {isMissingTenant
              ? t('statusPages.unauthorized.noTenantDescription')
              : t('statusPages.unauthorized.rbacDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent />
        <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          {!isMissingTenant && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void navigate({ to: '/' })}
              className="gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              <span>{t('statusPages.common.backToDashboard')}</span>
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            className="gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{t('statusPages.common.signOut')}</span>
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
