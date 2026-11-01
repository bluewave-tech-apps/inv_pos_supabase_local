/**
 * Bootstrap Initial Super Administrator Script
 * Feature: 003-auth-rbac-system
 * Usage: node scripts/bootstrap-super-admin.ts
 */

import { prisma } from '../src/lib/db/prisma.ts'
import { getSupabaseAdmin } from '../src/lib/supabase/admin.ts'

async function bootstrapSuperAdmin() {
  console.log('🚀 Starting Super Administrator Bootstrap...')

  const adminEmail = process.env.INITIAL_SUPER_ADMIN_EMAIL || 'admin@antigravity.pos'
  const adminPassword = process.env.INITIAL_SUPER_ADMIN_PASSWORD || 'SuperAdmin@Secure2026!'

  const supabaseAdmin = getSupabaseAdmin()

  // 1. Check or create Supabase Auth User
  console.log(`Checking Supabase Auth for: ${adminEmail}`)
  let authUserId: string

  const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers()
  if (listError) {
    throw new Error(`Failed to query Supabase Auth users: ${listError.message}`)
  }

  const existingAuthUser = listData.users.find((u) => u.email === adminEmail)

  if (existingAuthUser) {
    console.log(`✓ Existing Auth User found with UUID: ${existingAuthUser.id}`)
    authUserId = existingAuthUser.id
  } else {
    console.log(`Creating new Supabase Auth user for: ${adminEmail}...`)
    const { data: createData, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
      user_metadata: {
        firstName: 'System',
        lastName: 'Administrator',
        isSuperAdmin: true,
      },
    })

    if (createError || !createData.user) {
      throw new Error(`Failed to create Supabase Auth admin user: ${createError?.message}`)
    }

    authUserId = createData.user.id
    console.log(`✓ Auth user created successfully with UUID: ${authUserId}`)
  }

  // 2. Resolve primary company and branch
  let branch = await prisma.branch.findFirst({
    where: { isActive: true },
    orderBy: { id: 'asc' },
  })

  if (!branch) {
    let company = await prisma.company.findFirst()
    if (!company) {
      company = await prisma.company.create({
        data: {
          code: 'CORP-HQ',
          name: 'Antigravity Enterprise Headquarters',
          taxNumber: 'TAX-001',
          currencyCode: 'USD',
          countryCode: 'US',
        },
      })
    }

    branch = await prisma.branch.create({
      data: {
        companyId: company.id,
        branchCode: 'MAIN-HQ',
        name: 'Main Flagship Headquarters',
        branchType: 'HQ',
        isActive: true,
      },
    })
  }

  // 3. Upsert Employee profile linked to authUserId
  console.log(`Upserting employee profile for ${adminEmail}...`)
  let employee = await prisma.employee.findFirst({
    where: {
      OR: [{ authUserId }, { email: adminEmail }],
    },
  })

  if (!employee) {
    employee = await prisma.employee.create({
      data: {
        authUserId,
        employeeNumber: 'EMP-ADM-001',
        firstName: 'System',
        lastName: 'Administrator',
        email: adminEmail,
        jobTitle: 'Chief System Administrator',
        primaryBranchId: branch.id,
        status: 'ACTIVE',
        joinedAt: new Date(),
      },
    })
    console.log(`✓ Created employee profile: EMP-ADM-001 (ID: ${employee.id})`)
  } else {
    employee = await prisma.employee.update({
      where: { id: employee.id },
      data: {
        authUserId,
        status: 'ACTIVE',
      },
    })
    console.log(`✓ Linked existing employee profile (ID: ${employee.id}) to auth UUID: ${authUserId}`)
  }

  // 4. Find SUPER_ADMIN role
  const superAdminRole = await prisma.role.findUnique({
    where: { key: 'super_admin' },
  })

  if (!superAdminRole) {
    throw new Error("Role 'super_admin' not found in database. Please run seed script first.")
  }

  // 5. Upsert EmployeeRoleAssignment
  const existingAssignment = await prisma.employeeRoleAssignment.findFirst({
    where: {
      employeeId: employee.id,
      roleId: superAdminRole.id,
      status: 'ACTIVE',
    },
  })

  if (!existingAssignment) {
    const assignment = await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: employee.id,
        roleId: superAdminRole.id,
        scopeType: 'COMPANY',
        status: 'ACTIVE',
        effectiveFrom: new Date(),
        assignmentReason: 'Initial bootstrap of system super administrator',
      },
    })
    console.log(`✓ Assigned SUPER_ADMIN role (Company Scope) to ${adminEmail}`)

    await prisma.securityAuditLog.create({
      data: {
        actorAuthId: authUserId,
        actorEmployeeId: employee.id,
        eventType: 'ROLE_ASSIGNED',
        targetEntityType: 'ASSIGNMENT',
        targetEntityId: assignment.id,
        targetEmployeeId: employee.id,
        newValues: {
          roleKey: 'super_admin',
          scopeType: 'COMPANY',
        },
        reason: 'Initial system super admin bootstrap',
      },
    })
  } else {
    console.log(`✓ Super Admin assignment already active for ${adminEmail}`)
  }

  console.log('\n======================================================')
  console.log('🎉 Super Administrator Bootstrap Complete!')
  console.log('------------------------------------------------------')
  console.log(`Email:        ${adminEmail}`)
  console.log(`Password:     ${adminPassword}`)
  console.log(`Role:         SUPER_ADMIN (Company Scope)`)
  console.log(`Auth UUID:    ${authUserId}`)
  console.log(`Employee ID:  ${employee.id}`)
  console.log('======================================================\n')
}

bootstrapSuperAdmin()
  .catch((err) => {
    console.error('❌ Bootstrap failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
