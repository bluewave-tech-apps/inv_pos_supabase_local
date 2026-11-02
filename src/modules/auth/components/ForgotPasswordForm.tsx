/**
 * Forgot Password Form Component
 * Feature: 003-auth-rbac-system
 * @module modules/auth/components/ForgotPasswordForm
 */

import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { KeyRound, ArrowLeft, CheckCircle2, Loader2, AlertCircle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { forgotPasswordSchema, type ForgotPasswordInput } from '../schemas/auth.schema'
import { useAuth } from '../hooks/useAuth'

export function ForgotPasswordForm() {
  const [submitted, setSubmitted] = useState(false)
  const [serverMessage, setServerMessage] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const { forgotPassword } = useAuth()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = async (data: ForgotPasswordInput) => {
    setServerError(null)
    const result = await forgotPassword(data)
    setServerMessage(result.message || 'If an account exists, a recovery link has been dispatched.')
    setSubmitted(true)
  }

  return (
    <Card className="w-full max-w-md border-[#222d42] bg-[#111622] text-slate-100 shadow-2xl">
      <CardHeader className="space-y-1.5 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <KeyRound className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-lg font-bold text-white tracking-tight">
              Password Recovery
            </CardTitle>
          </div>
        </div>
        <CardDescription className="text-xs text-slate-400">
          Enter your registered work email to receive a secure recovery link.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {submitted ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-3.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <p className="font-semibold text-emerald-200">Recovery Request Dispatched</p>
                <p className="mt-1 text-slate-300 leading-relaxed">{serverMessage}</p>
              </div>
            </div>

            <Link to="/auth/login" className="block w-full">
              <Button variant="outline" className="w-full border-slate-700 hover:bg-slate-800 text-slate-300">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Return to Sign In
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {serverError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <div>{serverError}</div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Registered Email Address</label>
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

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-all mt-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Dispatching Recovery Email...
                </>
              ) : (
                'Send Recovery Link'
              )}
            </Button>

            <div className="pt-2 text-center text-xs text-slate-500">
              Remembered your credentials?{' '}
              <Link to="/auth/login" className="text-amber-400 hover:underline">
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

