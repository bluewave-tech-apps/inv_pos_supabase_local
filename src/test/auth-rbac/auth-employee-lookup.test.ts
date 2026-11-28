import 'dotenv/config'
import { describe, it, expect, afterAll } from 'vitest'
import { buildEmployeeLookupWhere } from '@/modules/auth/utils/employee-lookup'
import { prisma, closePrismaPool } from '@/lib/db/prisma'

describe('Employee Lookup Filter & Database Connectivity', () => {
  afterAll(async () => {
    await closePrismaPool()
  })

  describe('buildEmployeeLookupWhere', () => {
    it('builds an OR filter with trimmed email when email is provided', () => {
      const where = buildEmployeeLookupWhere('auth-uuid-123', '  user@company.com  ')
      expect(where).toEqual({
        OR: [{ authUserId: 'auth-uuid-123' }, { email: 'user@company.com' }],
      })
    })

    it('falls back to authUserId-only filter when email is undefined, null, or blank', () => {
      expect(buildEmployeeLookupWhere('auth-uuid-123')).toEqual({
        authUserId: 'auth-uuid-123',
      })
      expect(buildEmployeeLookupWhere('auth-uuid-123', null)).toEqual({
        authUserId: 'auth-uuid-123',
      })
      expect(buildEmployeeLookupWhere('auth-uuid-123', '   ')).toEqual({
        authUserId: 'auth-uuid-123',
      })
    })
  })

  describe('prisma.employee.findFirst live connectivity', () => {
    it('executes employee lookup via configured DATABASE_URL without ECONNREFUSED', async () => {
      const employee = await prisma.employee.findFirst({
        where: buildEmployeeLookupWhere(
          '00000000-0000-0000-0000-000000000000',
          'nonexistent@example.com'
        ),
        include: {
          department: { select: { id: true, name: true } },
          primaryBranch: { select: { id: true, name: true } },
        },
      })

      expect(employee).toBeNull()
    })
  })
})
