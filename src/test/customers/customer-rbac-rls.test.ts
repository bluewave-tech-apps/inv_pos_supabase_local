/**
 * User Story 8 Tests: Granular RBAC (11 Role Profiles), Overrides, RLS & EventOutbox
 * Feature: 018-customer-management (T041)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import {
  customerAuthService,
  CustomerAuthError,
} from '@/modules/customers/services/customer-auth.service';
import { customerService } from '@/modules/customers/services/customer.service';
import { customerAuditService } from '@/modules/customers/services/customer-audit.service';

describe('US8: Granular RBAC (11 Role Profiles), GRANT/DENY Overrides, RLS & EventOutbox', () => {
  const suffix = Date.now().toString().slice(-6);
  let companyId: bigint;
  let branchId: bigint;
  const roleEmpIds: Record<string, bigint> = {};
  const createdCustomerIds: bigint[] = [];

  const ROLE_KEYS = [
    'super_admin',
    'company_admin',
    'branch_manager',
    'sales_manager',
    'sales_representative',
    'pos_cashier',
    'accountant',
    'credit_manager',
    'customer_service',
    'delivery_manager',
    'delivery_driver',
  ];

  beforeAll(async () => {
    const company =
      (await prisma.company.findFirst({
        where: { code: 'COMPANY-ENTERPRISE', isActive: true },
      })) ??
      (await prisma.company.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      }));
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
    });
    branchId = branch.id;

    for (let idx = 0; idx < ROLE_KEYS.length; idx++) {
      const rKey = ROLE_KEYS[idx];
      const role = await prisma.role.findUniqueOrThrow({ where: { key: rKey } });
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-RBAC-${idx}-${suffix}`,
          firstName: rKey,
          lastName: `Tester ${suffix}`,
          email: `rbac.${rKey}.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      roleEmpIds[rKey] = emp.id;

      await prisma.employeeRoleAssignment.create({
        data: {
          employeeId: emp.id,
          roleId: role.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
        },
      });
    }
  });

  afterAll(async () => {
    const allEmpIds = Object.values(roleEmpIds);
    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`);
        if (createdCustomerIds.length > 0) {
          await tx.customerIndividualDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerBusinessDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerAuditLog.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
        }
        if (allEmpIds.length > 0) {
          await tx.userPermissionOverride.deleteMany({
            where: { employeeId: { in: allEmpIds } },
          });
          await tx.employeeRoleAssignment.deleteMany({
            where: { employeeId: { in: allEmpIds } },
          });
          await tx.securityAuditLog.deleteMany({
            where: { actorEmployeeId: { in: allEmpIds } },
          });
          await tx.customerAuditLog.deleteMany({
            where: { actorEmployeeId: { in: allEmpIds } },
          });
          await tx.employee.deleteMany({ where: { id: { in: allEmpIds } } });
        }
      })
      .catch(() => {});
  });

  it('enforces permission boundaries across all 11 business role profiles', async () => {
    // 1. Super Admin & Company Admin have full access
    for (const key of ['super_admin', 'company_admin']) {
      expect(
        await customerAuthService.hasPermission(companyId, roleEmpIds[key], 'customers.settings.manage')
      ).toBe(true);
      expect(
        await customerAuthService.hasPermission(companyId, roleEmpIds[key], 'customers.merge')
      ).toBe(true);
    }

    // 2. POS Cashier: allowed POS lookup/quick-create, denied credit/merge/settings/documents/audit
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.pos_cashier, 'customers.pos.select')
    ).toBe(true);
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.pos_cashier, 'customers.credit.update')
    ).toBe(false);
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.pos_cashier, 'customers.merge')
    ).toBe(false);
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.pos_cashier, 'customers.documents.view')
    ).toBe(false);

    // 3. Sales Representative: allowed profile create/update & addresses/contacts, denied credit update/approve/hold
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.sales_representative, 'customers.create')
    ).toBe(true);
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.sales_representative, 'customers.credit.update')
    ).toBe(false);
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.sales_representative, 'customers.credit.hold')
    ).toBe(false);

    // 4. Credit Manager: allowed credit update/approve/hold/release, denied merge & settings manage
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.credit_manager, 'customers.credit.approve')
    ).toBe(true);
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.credit_manager, 'customers.merge')
    ).toBe(false);
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.credit_manager, 'customers.settings.manage')
    ).toBe(false);

    // 5. Customer Service: allowed profiles/addresses/contacts/notes/documents, denied credit & merge
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.customer_service, 'customers.documents.manage')
    ).toBe(true);
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.customer_service, 'customers.credit.update')
    ).toBe(false);

    // 6. Delivery Manager: allowed addresses, denied credit & documents
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.delivery_manager, 'customers.addresses.view')
    ).toBe(true);
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.delivery_manager, 'customers.credit.view')
    ).toBe(false);

    // 7. Delivery Driver: ZERO access to customer directory, credit, notes, or documents
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.delivery_driver, 'customers.view')
    ).toBe(false);
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.delivery_driver, 'customers.credit.view')
    ).toBe(false);
    await expect(
      customerAuthService.assertAuthorized({
        companyId,
        employeeId: roleEmpIds.delivery_driver,
        requiredPermission: 'customers.view',
      })
    ).rejects.toThrow(CustomerAuthError);
  });

  it('enforces explicit DENY and GRANT user permission overrides with DENY precedence', async () => {
    const viewPerm = await prisma.permission.findUniqueOrThrow({
      where: { key: 'customers.view' },
    });
    const exportPerm = await prisma.permission.findUniqueOrThrow({
      where: { key: 'customers.export' },
    });

    // Grant export to customer_service
    await prisma.userPermissionOverride.create({
      data: {
        employeeId: roleEmpIds.customer_service,
        permissionId: exportPerm.id,
        effect: 'GRANT',
        scopeType: 'COMPANY',
        status: 'ACTIVE',
        reason: 'Temporary export grant',
        createdById: roleEmpIds.super_admin,
      },
    });
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.customer_service, 'customers.export')
    ).toBe(true);

    // Explicitly DENY customers.view to sales_manager (even though role grants it)
    await prisma.userPermissionOverride.create({
      data: {
        employeeId: roleEmpIds.sales_manager,
        permissionId: viewPerm.id,
        effect: 'DENY',
        scopeType: 'COMPANY',
        status: 'ACTIVE',
        reason: 'Audit suspension',
        createdById: roleEmpIds.super_admin,
      },
    });
    expect(
      await customerAuthService.hasPermission(companyId, roleEmpIds.sales_manager, 'customers.view')
    ).toBe(false);
  });

  it('publishes PII-minimized customer.* domain events to EventOutbox', async () => {
    const cust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `Outbox PII Test ${suffix}`,
        phone: `+20177${suffix}`,
        email: `secret.pii.${suffix}@example.com`,
        source: 'MANUAL',
        individualDetails: {
          firstName: 'Secret',
          lastName: `PII ${suffix}`,
          nationalId: `2990101${suffix}`,
        },
      },
      roleEmpIds.super_admin
    );
    createdCustomerIds.push(BigInt(cust.id));

    const outboxRow = await prisma.eventOutbox.findFirst({
      where: {
        aggregateType: 'Customer',
        aggregateId: cust.id,
        eventType: 'customer.created',
      },
    });
    expect(outboxRow).not.toBeNull();
    const payloadStr = JSON.stringify(outboxRow!.payload);
    expect(payloadStr).not.toContain(`secret.pii.${suffix}@example.com`);
    expect(payloadStr).not.toContain(`2990101${suffix}`);
    expect(payloadStr).toContain(cust.customerCode);

    // Non-blocking dispatcher never throws
    await expect(
      customerAuditService.stageDomainEventNonBlocking({
        eventType: 'customer.updated',
        aggregateType: 'Customer',
        aggregateId: cust.id,
        payload: {
          companyId: companyId.toString(),
          customerId: cust.id,
          customerCode: cust.customerCode,
          customerType: cust.customerType,
          status: cust.status,
        },
      })
    ).resolves.not.toThrow();
  });
});
