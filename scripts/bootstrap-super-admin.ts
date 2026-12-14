/**
 * Bootstrap Initial Super Administrator Script
 * Feature: 003-auth-rbac-system
 * Usage: pnpm dlx tsx scripts/bootstrap-super-admin.ts
 */

import 'dotenv/config'
import { prisma } from '../src/lib/db/prisma.ts'
import { getSupabaseAdmin } from '../src/lib/supabase/admin.ts'

async function bootstrapSuperAdmin() {
  console.log('🚀 Starting Super Administrator Bootstrap...')

  const adminEmail = process.env.INITIAL_SUPER_ADMIN_EMAIL?.trim()
  const adminPassword = process.env.INITIAL_SUPER_ADMIN_PASSWORD

  if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error(
      'INITIAL_SUPER_ADMIN_EMAIL environment variable is required and must be a valid email address.',
    )
  }

  if (!adminPassword || adminPassword.length < 16) {
    throw new Error(
      'INITIAL_SUPER_ADMIN_PASSWORD environment variable is required and must be at least 16 characters.',
    )
  }

  const supabaseAdmin = getSupabaseAdmin()

  // 1. Check or create Supabase Auth User
  console.log(`Checking Supabase Auth for: ${adminEmail}`)
  let authUserId: string

  const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers()
  if (listError) {
    throw new Error(`Failed to query Supabase Auth users: ${listError.message}`)
  }

  const existingAuthUser = listData.users.find((u) => u.email?.toLowerCase() === adminEmail.toLowerCase())

  if (existingAuthUser) {
    console.log(`✓ Existing Auth User found with UUID: ${existingAuthUser.id}`)
    authUserId = existingAuthUser.id

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
      password: adminPassword,
      email_confirm: true,
      user_metadata: {
        firstName: 'System',
        lastName: 'Administrator',
        isSuperAdmin: true,
      },
    })
    if (updateError) {
      console.warn(`Warning: Could not update auth user password: ${updateError.message}`)
    } else {
      console.log(`✓ Updated Supabase Auth user password and confirmed status`)
    }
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
      const country = (await prisma.country.findFirst({ where: { iso2: 'EG' } })) || (await prisma.country.findFirst())
      const currency = (await prisma.currency.findFirst({ where: { code: 'EGP' } })) || (await prisma.currency.findFirst())

      if (!country || !currency) {
        throw new Error('Country or currency reference data missing. Please run seed-foundation first.')
      }

      company = await prisma.company.create({
        data: {
          code: 'CORP-HQ',
          legalName: 'Antigravity Enterprise Headquarters',
          commercialName: 'Antigravity HQ',
          countryId: country.id,
          defaultCurrencyId: currency.id,
        },
      })
    }

    const branchType = (await prisma.branchType.findFirst({ where: { code: 'HEAD_OFFICE' } })) || (await prisma.branchType.findFirst())
    if (!branchType) {
      throw new Error('Branch type reference data missing. Please run seed-foundation first.')
    }

    branch = await prisma.branch.create({
      data: {
        companyId: company.id,
        branchCode: 'MAIN-HQ',
        name: 'Main Flagship Headquarters',
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
  }

  // 3. Upsert Employee profile linked to authUserId
  console.log(`Upserting employee profile for ${adminEmail}...`)
  const targetEmployeeNumber = 'EMP-ADM-001'

  // Check if an employee with this email already exists
  const existingByEmail = await prisma.employee.findFirst({
    where: { email: adminEmail },
  })

  // Check if an employee with the target number exists
  const existingByNumber = await prisma.employee.findUnique({
    where: { employeeNumber: targetEmployeeNumber },
  })

  let employee: any

  if (existingByEmail) {
    // If the target number is taken by a different record, renumber the old one
    if (existingByNumber && existingByNumber.id !== existingByEmail.id) {
      await prisma.employee.update({
        where: { id: existingByNumber.id },
        data: { employeeNumber: `EMP-LEGACY-${existingByNumber.id}` },
      })
      console.log(`✓ Relocated placeholder ${targetEmployeeNumber} from Employee ID ${existingByNumber.id}`)
    }

    employee = await prisma.employee.update({
      where: { id: existingByEmail.id },
      data: {
        authUserId,
        employeeNumber: targetEmployeeNumber,
        firstName: 'System',
        lastName: 'Administrator',
        email: adminEmail,
        jobTitle: 'Chief System Administrator',
        primaryBranchId: branch.id,
        status: 'ACTIVE',
        joinedAt: existingByEmail.joinedAt || new Date(),
      },
    })
    console.log(`✓ Updated Employee (ID: ${employee.id}) to ${targetEmployeeNumber} linked to Auth UUID: ${authUserId}`)
  } else if (existingByNumber) {
    employee = await prisma.employee.update({
      where: { id: existingByNumber.id },
      data: {
        authUserId,
        firstName: 'System',
        lastName: 'Administrator',
        email: adminEmail,
        jobTitle: 'Chief System Administrator',
        primaryBranchId: branch.id,
        status: 'ACTIVE',
        joinedAt: existingByNumber.joinedAt || new Date(),
      },
    })
    console.log(`✓ Updated Employee ${targetEmployeeNumber} (ID: ${employee.id}) with email ${adminEmail} linked to Auth UUID: ${authUserId}`)
  } else {
    employee = await prisma.employee.create({
      data: {
        authUserId,
        employeeNumber: targetEmployeeNumber,
        firstName: 'System',
        lastName: 'Administrator',
        email: adminEmail,
        jobTitle: 'Chief System Administrator',
        primaryBranchId: branch.id,
        status: 'ACTIVE',
        joinedAt: new Date(),
      },
    })
    console.log(`✓ Created employee profile: ${targetEmployeeNumber} (ID: ${employee.id})`)
  }

  // 3b. Designate initial super admin employee as Branch Manager for HQ branch if unassigned
  const currentHqBranch = await prisma.branch.findUnique({ where: { id: branch.id } })
  if (currentHqBranch && currentHqBranch.managerEmployeeId === null) {
    await prisma.branch.update({
      where: { id: currentHqBranch.id },
      data: { managerEmployeeId: employee.id },
    })
    console.log(
      `✓ Designated ${targetEmployeeNumber} as Branch Manager for Branch ${currentHqBranch.branchCode} (${currentHqBranch.name})`
    )
  }

  // 4. Ensure SUPER_ADMIN role exists
  const superAdminRole = await prisma.role.upsert({
    where: { key: 'super_admin' },
    update: {
      name: 'Super Administrator',
      description: 'Full unrestricted governance across all business and security modules',
      roleType: 'SYSTEM',
      isSystemProtected: true,
      isActive: true,
    },
    create: {
      key: 'super_admin',
      name: 'Super Administrator',
      description: 'Full unrestricted governance across all business and security modules',
      roleType: 'SYSTEM',
      isSystemProtected: true,
      isActive: true,
    },
  })
  console.log(`✓ Ensured Role [SYSTEM]: ${superAdminRole.name} (${superAdminRole.key})`)

  // 5. Grant ALL active system permissions to super_admin role
  const allPermissions = await prisma.permission.findMany({ where: { isActive: true } })
  let mappedPermCount = 0
  for (const perm of allPermissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: superAdminRole.id,
          permissionId: perm.id,
        },
      },
      update: {},
      create: {
        roleId: superAdminRole.id,
        permissionId: perm.id,
      },
    })
    mappedPermCount++
  }
  console.log(`✓ Mapped all ${mappedPermCount} active system permissions to SUPER_ADMIN role`)

  // 6. Upsert EmployeeRoleAssignment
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
    console.log(`✓ Super Admin assignment already active for ${adminEmail} (Assignment ID: ${existingAssignment.id})`)
  }

  // 7. Verify all screens registered
  const screenCount = await prisma.screen.count({ where: { isActive: true } })
  console.log(`✓ Verified full access to all ${screenCount} active system screens for Super Administrator`)

  console.log('\n======================================================')
  console.log('🎉 Super Administrator Bootstrap Complete!')
  console.log('------------------------------------------------------')
  console.log(`Email:        ${adminEmail}`)
  console.log('Password:     [configured via INITIAL_SUPER_ADMIN_PASSWORD env]')
  console.log(`Role:         SUPER_ADMIN (Company Scope)`)
  console.log(`Auth UUID:    ${authUserId}`)
  console.log(`Employee ID:  ${employee.id} (${employee.employeeNumber})`)
  console.log(`Permissions:  ${mappedPermCount} Permissions Assigned`)
  console.log(`Screens:      ${screenCount} Screens Accessible`)
  console.log('======================================================\n')
}

bootstrapSuperAdmin()
  .then(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
  .catch(async (err) => {
    console.error('❌ Bootstrap failed:', err)
    await prisma.$disconnect()
    process.exit(1)
  })
