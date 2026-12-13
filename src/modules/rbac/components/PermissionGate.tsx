/**
 * Permission Gate and Screen Guard UI Components
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/PermissionGate
 */

import React, { type ReactNode } from 'react'
import { ShieldAlert, ArrowLeft } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useAuthorization } from '../hooks/useAuthorization'

// ---------------------------------------------------------------------------
// PermissionGate
// ---------------------------------------------------------------------------

export interface PermissionGateProps {
  permission?: string
  anyOf?: string[]
  allOf?: string[]
  fallback?: ReactNode
  children: ReactNode
}

/**
 * Conditionally renders children if the authenticated user has the required permission(s).
 * Renders optional fallback (or null) if denied.
 */
export function PermissionGate({
  permission,
  anyOf,
  allOf,
  fallback = null,
  children,
}: PermissionGateProps) {
  const { hasPermission, hasAnyPermission, hasAllPermissions, isLoading } = useAuthorization()

  if (isLoading) {
    return null
  }

  let isAllowed = false

  if (permission) {
    isAllowed = hasPermission(permission)
  } else if (anyOf && anyOf.length > 0) {
    isAllowed = hasAnyPermission(anyOf)
  } else if (allOf && allOf.length > 0) {
    isAllowed = hasAllPermissions(allOf)
  } else {
    isAllowed = true
  }

  if (!isAllowed) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

// ---------------------------------------------------------------------------
// ScreenGuard
// ---------------------------------------------------------------------------

export interface ScreenGuardProps {
  screenKey: string
  fallback?: ReactNode
  children: ReactNode
}

/**
 * Guards entire screen views by checking registered screen key access.
 * If unauthorized, renders AccessDeniedNotice or custom fallback.
 */
export function ScreenGuard({
  screenKey,
  fallback,
  children,
}: ScreenGuardProps) {
  const { t } = useTranslation()
  const { canAccessScreen, isLoading } = useAuthorization()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-muted-foreground text-xs">
        {t('security.unauthorized.checkingAccess')}
      </div>
    )
  }

  const isAllowed = canAccessScreen(screenKey)

  if (!isAllowed) {
    return fallback ? <>{fallback}</> : <AccessDeniedNotice screenKey={screenKey} />
  }

  return <>{children}</>
}

// ---------------------------------------------------------------------------
// AccessDeniedNotice
// ---------------------------------------------------------------------------

export interface AccessDeniedNoticeProps {
  screenKey?: string
  message?: string
}

export function AccessDeniedNotice({
  screenKey,
  message,
}: AccessDeniedNoticeProps) {
  const { t } = useTranslation()
  const displayMessage = message || t('security.unauthorized.subtitle')

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-card border border-border rounded-2xl p-8 text-center space-y-5 shadow-2xl">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 shadow-lg shadow-rose-500/5">
          <ShieldAlert className="h-8 w-8" />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-black text-foreground tracking-tight">
            {t('security.unauthorized.title')}
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {displayMessage}
          </p>
          {screenKey && (
            <code className="inline-block text-[11px] font-mono bg-card border border-border text-muted-foreground px-2 py-0.5 rounded mt-1">
              {t('security.unauthorized.screenLabel', { screenKey })}
            </code>
          )}
        </div>

        <div className="pt-2 flex items-center justify-center gap-3">
          <Link to="/">
            <Button
              variant="outline"
              size="sm"
              className="border-border bg-card text-foreground/85 hover:text-white text-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              {t('error.returnHome')}
            </Button>
          </Link>
          <Link to={'/settings/security' as any}>
            <Button
              size="sm"
              className="bg-primary hover:bg-primary-hover text-primary-foreground font-bold text-xs"
            >
              {t('security.title')}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}

