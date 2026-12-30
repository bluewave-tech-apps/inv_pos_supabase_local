/**
 * Mandatory First-Login Password Change Modal
 * Feature: Employee Direct User Provisioning & Password Security Lifecycle
 * @module modules/employees/components/FirstLoginPasswordDialog
 */

import React, { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth, useAuthStore } from '@/modules/auth/hooks/useAuth'
import { completeFirstLoginPasswordChangeServerFn } from '@/modules/auth/api/auth.server'
import { supabase } from '@/lib/supabase/client'
import {
  ShieldAlert,
  Check,
  X,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Lock,
} from 'lucide-react'

export function FirstLoginPasswordDialog() {
  const { t } = useTranslation()
  const { isAuthenticated, employeeProfile, tenantContext, user, logout } = useAuth()
  const setSession = useAuthStore((s) => s.setSession)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Dialog is required if user is authenticated and isPasswordChanged is explicitly false
  const isOpen = Boolean(
    isAuthenticated && employeeProfile && employeeProfile.isPasswordChanged === false
  )

  // Real-time password criteria evaluation
  const checks = useMemo(() => {
    return {
      minLength: newPassword.length >= 8,
      hasUpper: /[A-Z]/.test(newPassword),
      hasLower: /[a-z]/.test(newPassword),
      hasNumber: /[0-9]/.test(newPassword),
      hasSpecial: /[^A-Za-z0-9]/.test(newPassword),
      matches: confirmPassword.length > 0 && newPassword === confirmPassword,
    }
  }, [newPassword, confirmPassword])

  const strengthScore = useMemo(() => {
    const passed = [
      checks.minLength,
      checks.hasUpper,
      checks.hasLower,
      checks.hasNumber,
      checks.hasSpecial,
    ].filter(Boolean).length
    return passed
  }, [checks])

  const strengthDetails = useMemo(() => {
    if (newPassword.length === 0) {
      return { label: 'Enter password', color: 'bg-slate-700', textColor: 'text-muted-foreground', percent: 0 }
    }
    switch (strengthScore) {
      case 1:
        return { label: 'Weak', color: 'bg-red-500', textColor: 'text-red-400', percent: 20 }
      case 2:
        return { label: 'Weak', color: 'bg-rose-500', textColor: 'text-rose-400', percent: 40 }
      case 3:
        return { label: 'Fair', color: 'bg-amber-500', textColor: 'text-amber-400', percent: 60 }
      case 4:
        return { label: 'Good', color: 'bg-sky-500', textColor: 'text-sky-400', percent: 80 }
      case 5:
        return { label: 'Strong', color: 'bg-emerald-500', textColor: 'text-emerald-400', percent: 100 }
      default:
        return { label: 'Weak', color: 'bg-red-500', textColor: 'text-red-400', percent: 10 }
    }
  }, [strengthScore, newPassword])

  const isFormValid = strengthScore === 5 && checks.matches

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isFormValid || isSubmitting) return

    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      // 1. Fetch current active session token for server verification & audit
      const { data: sessionData } = await supabase.auth.getSession()
      const accessToken = sessionData.session?.access_token

      // 2. Complete first-login password change on server (single authoritative update + DB sync & audit)
      const res = await completeFirstLoginPasswordChangeServerFn({
        data: {
          newPassword,
        },
        headers: accessToken
          ? { Authorization: `Bearer ${accessToken}` }
          : undefined,
      })

      if (res.success) {
        await supabase.auth.refreshSession().catch(() => {})
        // Update local session state to remove the modal while preserving tenantContext
        if (employeeProfile) {
          setSession(
            user,
            {
              ...employeeProfile,
              status:
                employeeProfile.status === 'INVITED'
                  ? 'ACTIVE'
                  : employeeProfile.status,
              isPasswordChanged: true,
            },
            'tenantContext' in res && res.tenantContext
              ? res.tenantContext
              : tenantContext,
          )
        }
      } else {
        setErrorMessage(res.message || 'Failed to update password')
        if (
          'redirectPath' in res &&
          typeof res.redirectPath === 'string' &&
          res.redirectPath
        ) {
          window.location.assign(res.redirectPath)
        }
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to complete password change',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleLogout = async () => {
    if (logout) {
      await logout()
    } else {
      window.location.href = '/auth/login'
    }
  }

  if (!isOpen) return null

  return (
    <Dialog open={isOpen} onOpenChange={() => {}}>
      <DialogContent
        hideCloseButton
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        className="max-w-md border-amber-500/30 bg-background text-foreground shadow-2xl"
      >
        <DialogHeader className="space-y-2 text-left">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 shadow-inner">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
                {t('employees.passwordModal.title')}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {t('employees.passwordModal.subtitle')}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {errorMessage && (
          <div className="rounded-[11px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-2.5 text-xs text-[var(--status-rose-text)]">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {/* New Password */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-primary-text" />
              {t('employees.passwordModal.newPassword')} *
            </label>
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new strong password"
                className="pr-10 border-border bg-card/80 text-foreground font-mono text-sm focus:border-primary"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Strength Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-muted-foreground">Password Strength:</span>
              <span className={`font-semibold ${strengthDetails.textColor}`}>
                {strengthDetails.label}
              </span>
            </div>
            <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${strengthDetails.color}`}
                style={{ width: `${strengthDetails.percent}%` }}
              />
            </div>
          </div>

          {/* Confirm Password */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground/85">
              {t('employees.passwordModal.confirmPassword')} *
            </label>
            <div className="relative">
              <Input
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-type your new password"
                className="pr-10 border-border bg-card/80 text-foreground font-mono text-sm focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {confirmPassword.length > 0 && !checks.matches && (
              <p className="text-[11px] text-red-400">{t('employees.passwordModal.mismatch')}</p>
            )}
          </div>

          {/* Live Validation Checklist Hints */}
          <div className="p-3 rounded-lg border border-border bg-card/50 space-y-1.5">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider block mb-1">
              Security Requirements
            </span>
            <div className="grid grid-cols-1 gap-1 text-xs">
              <div className={`flex items-center gap-2 ${checks.minLength ? 'text-emerald-400' : 'text-muted-foreground'}`}>
                {checks.minLength ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <X className="h-3.5 w-3.5 text-slate-600" />}
                <span>At least 8 characters long</span>
              </div>
              <div className={`flex items-center gap-2 ${checks.hasUpper ? 'text-emerald-400' : 'text-muted-foreground'}`}>
                {checks.hasUpper ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <X className="h-3.5 w-3.5 text-slate-600" />}
                <span>At least one uppercase letter (A-Z)</span>
              </div>
              <div className={`flex items-center gap-2 ${checks.hasLower ? 'text-emerald-400' : 'text-muted-foreground'}`}>
                {checks.hasLower ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <X className="h-3.5 w-3.5 text-slate-600" />}
                <span>At least one lowercase letter (a-z)</span>
              </div>
              <div className={`flex items-center gap-2 ${checks.hasNumber ? 'text-emerald-400' : 'text-muted-foreground'}`}>
                {checks.hasNumber ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <X className="h-3.5 w-3.5 text-slate-600" />}
                <span>At least one number (0-9)</span>
              </div>
              <div className={`flex items-center gap-2 ${checks.hasSpecial ? 'text-emerald-400' : 'text-muted-foreground'}`}>
                {checks.hasSpecial ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <X className="h-3.5 w-3.5 text-slate-600" />}
                <span>At least one special symbol (!@#$%^&*)</span>
              </div>
              <div className={`flex items-center gap-2 ${checks.matches ? 'text-emerald-400' : 'text-muted-foreground'}`}>
                {checks.matches ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <X className="h-3.5 w-3.5 text-slate-600" />}
                <span>Passwords match</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="border-border text-muted-foreground hover:text-rose-400 hover:bg-rose-950/20"
            >
              <LogOut className="mr-1.5 h-3.5 w-3.5" />
              {t('navbar.signOut')}
            </Button>

            <Button
              type="submit"
              disabled={!isFormValid || isSubmitting}
              className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t('common.actions.loading')}
                </>
              ) : (
                <>
                  <Check className="mr-2 h-4 w-4" />
                  {t('employees.passwordModal.savePassword')}
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
