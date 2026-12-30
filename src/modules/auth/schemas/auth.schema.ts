import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  rememberMe: z.boolean().optional().default(false),
})

export const registerSchema = z
  .object({
    fullName: z.string().min(2, 'Full name is required'),
    email: z.string().email('Please enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Confirm password is required'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })

export const forgotPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
})

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special symbol')

export const resetPasswordSchema = z
  .object({
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(8, 'Confirm password is required'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })

export const completeFirstLoginPasswordSchema = z.object({
  newPassword: strongPasswordSchema,
  accessToken: z.string().optional(),
})

export const acceptInvitationSchema = z
  .object({
    token: z.string().min(1, 'Invitation token is required'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Confirm password is required'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })

export type LoginInput = z.infer<typeof loginSchema>
export type RegisterInput = z.infer<typeof registerSchema>
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
export type CompleteFirstLoginPasswordInput = z.infer<typeof completeFirstLoginPasswordSchema>
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>

type TranslateFn = (key: string) => string

export function createStrongPasswordSchema(t: TranslateFn) {
  return z
    .string()
    .min(8, t('auth:validation.passwordMin8'))
    .regex(/[A-Z]/, t('auth:validation.passwordUpper'))
    .regex(/[a-z]/, t('auth:validation.passwordLower'))
    .regex(/[0-9]/, t('auth:validation.passwordNumber'))
    .regex(/[^A-Za-z0-9]/, t('auth:validation.passwordSpecial'))
}

export function createLoginSchema(t: TranslateFn) {
  return z.object({
    email: z.string().email(t('auth:validation.invalidEmail')),
    password: z.string().min(6, t('auth:validation.passwordMin6')),
    rememberMe: z.boolean().optional().default(false),
  })
}

export function createForgotPasswordSchema(t: TranslateFn) {
  return z.object({
    email: z.string().email(t('auth:validation.invalidEmail')),
  })
}

export function createResetPasswordSchema(t: TranslateFn) {
  return z
    .object({
      newPassword: createStrongPasswordSchema(t),
      confirmPassword: z.string().min(8, t('auth:validation.confirmPasswordRequired')),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: t('auth:validation.passwordsMismatch'),
      path: ['confirmPassword'],
    })
}

export function createAcceptInvitationSchema(t: TranslateFn) {
  return z
    .object({
      token: z.string().min(1, t('auth:validation.tokenRequired')),
      password: createStrongPasswordSchema(t),
      confirmPassword: z.string().min(8, t('auth:validation.confirmPasswordRequired')),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: t('auth:validation.passwordsMismatch'),
      path: ['confirmPassword'],
    })
}

export function translateAuthServerError(
  rawMessage: string | null | undefined,
  t: TranslateFn,
  fallbackKey: string = 'auth:errors.generic',
): string {
  const msg = (rawMessage || '').trim()
  if (!msg) return t(fallbackKey)
  const lower = msg.toLowerCase()
  if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
    return t('auth:errors.invalidCredentials')
  }
  if (lower.includes('session has expired') || lower.includes('auth session missing')) {
    return t('auth:errors.sessionExpired')
  }
  if (lower.includes('invalid or expired invitation token')) {
    return t('auth:errors.invalidInvitationToken')
  }
  if (lower.includes('too many')) {
    return t('auth:errors.tooManyAttempts')
  }
  return msg
}
