/**
 * Production Login Form Component
 * Feature: 003-auth-rbac-system
 * @module modules/auth/components/LoginForm
 */

import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { ShieldCheck, LogIn, Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { loginSchema, type LoginInput } from '../schemas/auth.schema'
import { useAuth } from '../hooks/useAuth'

interface LoginFormProps {
  redirectTo?: string
}

export function LoginForm({ redirectTo = '/' }: LoginFormProps) {
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const { login } = useAuth()
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: false,
    },
  })

  const onSubmit = async (data: LoginInput) => {
    setServerError(null)
    const result = await login(data)
    if (result.success) {
      navigate({ to: redirectTo as any })
    } else {
      setServerError(result.message || 'Invalid credentials or access denied.')
    }
  }

  return (
    <Card className="w-full max-w-md rounded-[18px] border-border bg-card text-foreground">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="apple-display text-lg font-semibold text-foreground">
              Enterprise Operations Sign In
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-muted-foreground">
          Enter your authorized corporate credentials to access the terminal.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {serverError && (
          <div className="mb-4 flex items-start gap-2.5 rounded-[11px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-xs text-[var(--status-rose-text)]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="flex-1">{serverError}</div>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Corporate Email</label>
            <Input
              type="email"
              placeholder="operator@company.com"
              {...register('email')}
            />
            {errors.email && (
              <p className="text-[11px] text-[var(--status-rose-text)] font-medium">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">Password</label>
              <Link
                to="/auth/forgot-password"
                className="text-[11px] font-medium text-primary-text hover:underline transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••••••"
                className="pe-10"
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && (
              <p className="text-[11px] text-[var(--status-rose-text)] font-medium">{errors.password.message}</p>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="rememberMe"
              className="h-3.5 w-3.5 rounded border-input bg-card accent-primary focus:ring-ring"
              {...register('rememberMe')}
            />
            <label htmlFor="rememberMe" className="text-xs text-muted-foreground select-none cursor-pointer">
              Remember active session
            </label>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
                Authenticating...
              </>
            ) : (
              <>
                <LogIn className="me-2 h-4 w-4" />
                Sign In to Terminal
              </>
            )}
          </Button>

          <div className="pt-2 text-center text-xs text-muted-foreground">
            Have an employee invitation?{' '}
            <Link to={'/auth/accept-invitation' as any} className="font-medium text-primary-text hover:underline">
              Accept invite
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
