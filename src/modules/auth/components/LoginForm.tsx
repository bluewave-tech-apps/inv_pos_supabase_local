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
    <Card className="w-full max-w-md border-[#222d42] bg-[#111622] text-slate-100 shadow-2xl">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-lg font-bold text-white tracking-tight">
              Enterprise Operations Sign In
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-slate-400">
          Enter your authorized corporate credentials to access the terminal.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {serverError && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <div className="flex-1">{serverError}</div>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Corporate Email</label>
            <Input
              type="email"
              placeholder="operator@company.com"
              className="border-slate-800 bg-slate-900/80 text-white placeholder:text-slate-500 focus:border-amber-400"
              {...register('email')}
            />
            {errors.email && (
              <p className="text-[11px] text-red-400 font-medium">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-300">Password</label>
              <Link
                to="/auth/forgot-password"
                className="text-[11px] text-amber-400 hover:text-amber-300 hover:underline transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••••••"
                className="border-slate-800 bg-slate-900/80 pr-10 text-white placeholder:text-slate-500 focus:border-amber-400"
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && (
              <p className="text-[11px] text-red-400 font-medium">{errors.password.message}</p>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="rememberMe"
              className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-amber-400"
              {...register('rememberMe')}
            />
            <label htmlFor="rememberMe" className="text-xs text-slate-400 select-none cursor-pointer">
              Remember active session
            </label>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-all mt-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Authenticating...
              </>
            ) : (
              <>
                <LogIn className="mr-2 h-4 w-4" />
                Sign In to Terminal
              </>
            )}
          </Button>

          <div className="pt-2 text-center text-xs text-slate-500">
            Have an employee invitation?{' '}
            <Link to={'/auth/accept-invitation' as any} className="text-amber-400 hover:underline">
              Accept invite
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
