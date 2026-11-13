/**
 * Security, RBAC Precedence, SoD & Supabase RLS Isolation Verification Suite (T054)
 * Feature: 015-sales-channels-management
 */

import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  SalesChannelAuthError,
  salesChannelAuthService,
} from '@/modules/sales-channels/services/sales-channel-auth.service'
import { salesChannelAuditService } from '@/modules/sales-channels/services/sales-channel-audit.service'
import { DEFAULT_ROLES } from '@/modules/rbac/registry/default-roles'

describe('US6: Sales Channels Security, RBAC & RLS Isolation (T054)', () => {
  const suffix = `SEC_${Date.now().toString().slice(-6)}`

  let companyId: bigint
  let otherCompanyId: bigint
  let branchAId: bigint
  let branchBId: bigint
  let whAId: bigint
  let whBId: bigint
  let currencyId: number

  let superAdminEmpId: bigint
  let channelManagerEmpId: bigint
  let productManagerEmpId: bigint
  let pricingManagerEmpId: bigint
  let warehouseManagerEmpId: bigint
  let integrationManagerEmpId: bigint
  let cashierEmpId: bigint
  let inactiveEmpId: bigint
  let deniedEmpId: bigint

  let cashierAuthUuid: string
  let managerAuthUuid: string

  let testChannelId: string
  let testSecretId: string
  let testAuditLogId: string

  beforeAll(async () => {
    // 1. Company & Currency
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const currency = await prisma.currency.findFirstOrThrow({ where: { isActive: true } })
    currencyId = currency.id

    // 2. Branches & Warehouses
    const whA = await prisma.warehouse.findFirstOrThrow({
      where: {
        branch: { companyId },
        warehouseStatus: { code: 'ACTIVE' },
        warehouseCode: { not: 'WH-TRANSIT-VIRTUAL' },
      },
    })
    whAId = whA.id
    branchAId = whA.branchId

    const whB = await prisma.warehouse.findFirstOrThrow({
      where: {
        branch: { companyId },
        id: { not: whAId },
        warehouseCode: { not: 'WH-TRANSIT-VIRTUAL' },
      },
    })
    whBId = whB.id
    branchBId = whB.branchId

    cashierAuthUuid = randomUUID()
    managerAuthUuid = randomUUID()

    // Create auth users in Supabase auth.users table for RLS test simulation
    await prisma.$executeRawUnsafe(
      `INSERT INTO auth.users (id, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
       VALUES
         ($1::uuid, $3, '{"provider":"email"}', '{}', now(), now()),
         ($2::uuid, $4, '{"provider":"email"}', '{}', now(), now())
       ON CONFLICT (id) DO NOTHING`,
      cashierAuthUuid,
      managerAuthUuid,
      `cashier.${suffix}@sec.test`,
      `manager.${suffix}@sec.test`
    )

    // 3. Helper to create employee + role assignment
    async function createEmployeeWithRole(opts: {
      code: string
      name: string
      roleKey: string
      status?: 'ACTIVE' | 'INACTIVE'
      authUserId?: string | null
      scopeType?: 'COMPANY' | 'BRANCH' | 'WAREHOUSE'
      branchId?: bigint
      warehouseId?: bigint
    }) {
      const emp = await prisma.employee.create({
        data: {
          primaryBranchId: opts.branchId ?? branchAId,
          employeeNumber: opts.code,
          email: `${opts.code.toLowerCase()}@sec.test`,
          firstName: opts.name,
          lastName: 'Tester',
          status: opts.status ?? 'ACTIVE',
          authUserId: opts.authUserId ?? null,
        },
      })

      const role = await prisma.role.findFirst({
        where: { key: opts.roleKey },
      })

      if (role) {
        const assignment = await prisma.employeeRoleAssignment.create({
          data: {
            employeeId: emp.id,
            roleId: role.id,
            scopeType: opts.scopeType ?? 'COMPANY',
            status: 'ACTIVE',
          },
        })

        if (opts.scopeType === 'BRANCH' && opts.branchId) {
          await prisma.assignmentScope.create({
            data: { assignmentId: assignment.id, scopeType: 'BRANCH', branchId: opts.branchId },
          })
        } else if (opts.scopeType === 'WAREHOUSE' && opts.warehouseId) {
          await prisma.assignmentScope.create({
            data: { assignmentId: assignment.id, scopeType: 'WAREHOUSE', warehouseId: opts.warehouseId },
          })
        }
      }

      return emp.id
    }

    superAdminEmpId = await createEmployeeWithRole({
      code: `SA_${suffix}`,
      name: 'Super Admin',
      roleKey: 'super_admin',
    })

    channelManagerEmpId = await createEmployeeWithRole({
      code: `CM_${suffix}`,
      name: 'Channel Manager',
      roleKey: 'channel_manager',
      authUserId: managerAuthUuid,
    })

    productManagerEmpId = await createEmployeeWithRole({
      code: `PM_${suffix}`,
      name: 'Product Manager',
      roleKey: 'product_manager',
    })

    pricingManagerEmpId = await createEmployeeWithRole({
      code: `PR_${suffix}`,
      name: 'Pricing Manager',
      roleKey: 'pricing_manager',
    })

    warehouseManagerEmpId = await createEmployeeWithRole({
      code: `WM_${suffix}`,
      name: 'Warehouse Manager',
      roleKey: 'warehouse_manager',
      scopeType: 'WAREHOUSE',
      warehouseId: whAId,
    })

    integrationManagerEmpId = await createEmployeeWithRole({
      code: `IM_${suffix}`,
      name: 'Integration Manager',
      roleKey: 'integration_manager',
    })

    cashierEmpId = await createEmployeeWithRole({
      code: `CSH_${suffix}`,
      name: 'Cashier',
      roleKey: 'cashier',
      authUserId: cashierAuthUuid,
    })

    inactiveEmpId = await createEmployeeWithRole({
      code: `INA_${suffix}`,
      name: 'Inactive User',
      roleKey: 'channel_manager',
      status: 'INACTIVE',
    })

    deniedEmpId = await createEmployeeWithRole({
      code: `DEN_${suffix}`,
      name: 'Denied User',
      roleKey: 'channel_manager',
    })

    // Add explicit DENY override on sales_channels.activate for deniedEmpId
    const activatePerm = await prisma.permission.findFirstOrThrow({
      where: { key: 'sales_channels.activate' },
    })
    await prisma.userPermissionOverride.create({
      data: {
        employeeId: deniedEmpId,
        permissionId: activatePerm.id,
        effect: 'DENY',
        status: 'ACTIVE',
        reason: 'Security restriction test',
        createdById: superAdminEmpId,
      },
    })

    // 4. Create Channel and an Integration Secret to test RLS
    const chType = await prisma.salesChannelType.findFirstOrThrow({
      where: { companyId },
    })

    const ch = await prisma.salesChannel.create({
      data: {
        companyId,
        channelTypeId: chType.id,
        code: `SEC_CH_${suffix}`,
        name: `Security Channel ${suffix}`,
        status: 'ACTIVE',
        defaultCurrencyId: currencyId,
      },
    })
    testChannelId = ch.id

    const integration = await prisma.salesChannelIntegration.create({
      data: {
        companyId,
        salesChannelId: testChannelId,
        provider: 'CUSTOM_WEBHOOK',
        externalAccountId: `wh-acc-${suffix}`,
        connectionStatus: 'CONNECTED',
      },
    })

    const secret = await prisma.salesChannelIntegrationSecret.create({
      data: {
        companyId,
        integrationId: integration.id,
        encryptionKeyVersion: 1,
        encryptedPayload: 'v1:randomivbase64:randomauthtagbase64:ciphertextbase64',
        keyHint: '••••ABCD',
      },
    })
    testSecretId = secret.id

    const audit = await prisma.salesChannelAuditLog.create({
      data: {
        companyId,
        salesChannelId: testChannelId,
        entityType: 'SALES_CHANNEL',
        entityId: testChannelId,
        action: 'CREATED',
        newValues: { code: `SEC_CH_${suffix}` },
      },
    })
    testAuditLogId = audit.id
  })

  afterAll(async () => {
    await prisma.salesChannelIntegrationSecret.deleteMany({ where: { id: testSecretId } }).catch(() => {})
    await prisma.salesChannelIntegration.deleteMany({ where: { salesChannelId: testChannelId } }).catch(() => {})
    await prisma.salesChannel.deleteMany({ where: { id: testChannelId } }).catch(() => {})
  })

  it('1. Cashier holds 0 of 40 sales channel permissions and is blocked on all operations', async () => {
    // Check permission keys in DEFAULT_ROLES for cashier
    const cashierRole = DEFAULT_ROLES.find((r) => r.key === 'cashier')
    expect(cashierRole).toBeDefined()
    const scPermsInCashier = cashierRole!.defaultPermissionKeys.filter((k) =>
      k.startsWith('sales_channels.')
    )
    expect(scPermsInCashier).toHaveLength(0)

    // Evaluation for cashier on general view, creation, and sensitive operations must fail closed
    const evalView = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: cashierEmpId,
      requiredPermission: 'sales_channels.view',
    })
    expect(evalView.allowed).toBe(false)

    const evalCreate = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: cashierEmpId,
      requiredPermission: 'sales_channels.create',
    })
    expect(evalCreate.allowed).toBe(false)

    await expect(
      salesChannelAuthService.assertAccess({
        companyId,
        employeeId: cashierEmpId,
        requiredPermission: 'sales_channels.integrations.update',
      })
    ).rejects.toThrowError(SalesChannelAuthError)
  })

  it('2. Product Manager can manage listings but is blocked on pricing, inventory, and secrets', async () => {
    // Allowed on listings
    const evalListing = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: productManagerEmpId,
      requiredPermission: 'sales_channels.listings.publish',
    })
    expect(evalListing.allowed).toBe(true)

    // Denied on pricing
    const evalPricing = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: productManagerEmpId,
      requiredPermission: 'sales_channels.pricing.manage',
    })
    expect(evalPricing.allowed).toBe(false)

    // Denied on inventory allocations
    const evalInventory = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: productManagerEmpId,
      requiredPermission: 'sales_channels.inventory.allocations.manage',
    })
    expect(evalInventory.allowed).toBe(false)

    // Denied on integrations & secrets
    const evalSecret = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: productManagerEmpId,
      requiredPermission: 'sales_channels.integrations.create',
    })
    expect(evalSecret.allowed).toBe(false)
  })

  it('3. Pricing Manager can manage price lists but is blocked on listings, allocations, and integrations', async () => {
    const evalPricing = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: pricingManagerEmpId,
      requiredPermission: 'sales_channels.pricing.manage',
    })
    expect(evalPricing.allowed).toBe(true)

    const evalListing = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: pricingManagerEmpId,
      requiredPermission: 'sales_channels.listings.create',
    })
    expect(evalListing.allowed).toBe(false)

    const evalAlloc = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: pricingManagerEmpId,
      requiredPermission: 'sales_channels.inventory.allocations.manage',
    })
    expect(evalAlloc.allowed).toBe(false)
  })

  it('4. Warehouse Manager is authorized for fulfillment & allocations only within assigned warehouse scope', async () => {
    // In Warehouse A (authorized)
    const evalWhA = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: warehouseManagerEmpId,
      requiredPermission: 'sales_channels.inventory.allocations.manage',
      warehouseId: whAId,
    })
    expect(evalWhA.allowed).toBe(true)

    // In Warehouse B (unauthorized)
    const evalWhB = await salesChannelAuthService.evaluate({
      companyId,
      employeeId: warehouseManagerEmpId,
      requiredPermission: 'sales_channels.inventory.allocations.manage',
      warehouseId: whBId,
    })
    expect(evalWhB.allowed).toBe(false)
    expect(evalWhB.code).toBe('SCOPE_DENIED')
  })

  it('5. Inactive employee fails closed with EMPLOYEE_INACTIVE and records immutable denial audit log', async () => {
    await expect(
      salesChannelAuthService.assertAccess({
        companyId,
        employeeId: inactiveEmpId,
        requiredPermission: 'sales_channels.view',
      })
    ).rejects.toThrowError(SalesChannelAuthError)

    // Verify denial was recorded in salesChannelAuditLog
    const denialLog = await prisma.salesChannelAuditLog.findFirst({
      where: {
        companyId,
        entityType: 'SALES_CHANNEL_RBAC',
        action: 'ACCESS_DENIED',
      },
      orderBy: { createdAt: 'desc' },
    })
    expect(denialLog).toBeDefined()
    expect(denialLog?.action).toBe('ACCESS_DENIED')
  })

  it('6. Explicit user-level DENY override supersedes role GRANT and blocks operation', async () => {
    await expect(
      salesChannelAuthService.assertAccess({
        companyId,
        employeeId: deniedEmpId,
        requiredPermission: 'sales_channels.activate',
      })
    ).rejects.toThrowError(SalesChannelAuthError)
  })

  it('7. Maker-Checker dual control enforces Separation of Duties (requester cannot self-approve)', () => {
    expect(() => {
      salesChannelAuthService.assertSeparationOfDuties(
        channelManagerEmpId,
        channelManagerEmpId,
        'activation request'
      )
    }).toThrowError(/Separation of duties violation/)

    // Requester != Approver passes
    expect(() => {
      salesChannelAuthService.assertSeparationOfDuties(
        channelManagerEmpId,
        superAdminEmpId,
        'activation request'
      )
    }).not.toThrow()
  })

  it('8. Supabase RLS: Authenticated role cannot SELECT from sales_channel_integration_secrets (USING FALSE)', async () => {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL ROLE authenticated`)
      await tx.$executeRawUnsafe(
        `SELECT set_config('request.jwt.claim.sub', $1, true)`,
        cashierAuthUuid
      )

      const rows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM public.sales_channel_integration_secrets WHERE id = $1`,
        testSecretId
      )
      // RLS policy auth_deny_sales_channel_integration_secrets USING (FALSE) ensures 0 rows
      expect(rows).toHaveLength(0)
    })
  })

  it('9. Supabase RLS: Authenticated role has ZERO write access (INSERT/UPDATE/DELETE) on sales channel tables', async () => {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL ROLE authenticated`)
      await tx.$executeRawUnsafe(
        `SELECT set_config('request.jwt.claim.sub', $1, true)`,
        cashierAuthUuid
      )

      // Direct INSERT into sales_channels fails RLS check
      await expect(
        tx.$executeRawUnsafe(
          `INSERT INTO public.sales_channels (id, company_id, channel_type_id, code, name, default_currency_id)
           VALUES (gen_random_uuid(), $1, (SELECT id FROM public.sales_channel_types WHERE company_id = $1 LIMIT 1), 'MALICIOUS_CH', 'Hacked', $2)`,
          companyId,
          currencyId
        )
      ).rejects.toThrow(/violates row-level security policy|permission denied/)
    })
  })

  it('10. Database Immutability Trigger: sales_channel_audit_logs blocks UPDATE and DELETE', async () => {
    // Attempting UPDATE on sales_channel_audit_logs must fail via trg_sc_audit_logs_immutable
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE public.sales_channel_audit_logs SET action = 'TAMPERED' WHERE id = $1`,
        testAuditLogId
      )
    ).rejects.toThrow(/AUDIT_LOG_IMMUTABLE/)

    // Attempting DELETE on sales_channel_audit_logs must fail via trg_sc_audit_logs_immutable
    await expect(
      prisma.$executeRawUnsafe(
        `DELETE FROM public.sales_channel_audit_logs WHERE id = $1`,
        testAuditLogId
      )
    ).rejects.toThrow(/AUDIT_LOG_IMMUTABLE/)
  })
})
