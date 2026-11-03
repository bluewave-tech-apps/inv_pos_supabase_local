import { prisma } from '@/lib/db/prisma'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export interface TenantContext {
  companyId: bigint
  employeeId: bigint | null
  userId: string | null
}

export async function getTenantContext(): Promise<TenantContext> {
  try {
    const supabase = createServerSupabaseClient()
    const { data } = await supabase.auth.getUser()
    if (data?.user) {
      const employee = await prisma.employee.findFirst({
        where: {
          OR: [{ authUserId: data.user.id }, { email: data.user.email || '' }],
        },
        include: {
          primaryBranch: { select: { companyId: true } },
        },
      })
      if (employee) {
        return {
          companyId: employee.primaryBranch.companyId,
          employeeId: employee.id,
          userId: data.user.id,
        }
      }
    }
  } catch {
    // Ignore context error when request headers are absent
  }

  // Deterministic fallback: prefer primary enterprise company (COMPANY-ENTERPRISE) or order by ID ascending
  const defaultCompany =
    (await prisma.company.findFirst({
      where: { code: 'COMPANY-ENTERPRISE', isActive: true },
      select: { id: true },
    })) ??
    (await prisma.company.findFirst({
      where: { isActive: true },
      orderBy: { id: 'asc' },
      select: { id: true },
    }))

  if (!defaultCompany) {
    throw new Error('No active company found in database')
  }

  return {
    companyId: defaultCompany.id,
    employeeId: null,
    userId: null,
  }
}
