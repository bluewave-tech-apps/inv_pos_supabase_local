import { createServerFn } from '@tanstack/react-start'
import { loginSchema, registerSchema, forgotPasswordSchema } from '../schemas/auth.schema'
import { prisma } from '@/lib/db/prisma'

/**
 * Server function: Authenticate user
 */
export const loginServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => loginSchema.parse(data))
  .handler(async ({ data }) => {
    // Scaffold: Hook into Supabase Auth & Prisma User profile
    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    })

    return {
      success: true,
      message: 'Authentication scaffold initialized',
      user: user
        ? {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            roles: user.userRoles.map((ur) => ur.role.name),
          }
        : null,
    }
  })

/**
 * Server function: Register new user
 */
export const registerServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => registerSchema.parse(data))
  .handler(async ({ data }) => {
    return {
      success: true,
      message: 'Registration scaffold initialized for ' + data.email,
    }
  })

/**
 * Server function: Send password reset
 */
export const forgotPasswordServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => forgotPasswordSchema.parse(data))
  .handler(async ({ data }) => {
    return {
      success: true,
      message: 'Reset link requested for ' + data.email,
    }
  })

/**
 * Server function: Get current session user
 */
export const getCurrentSessionServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    return {
      user: null,
      isAuthenticated: false,
    }
  })
