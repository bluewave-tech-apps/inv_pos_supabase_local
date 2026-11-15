/**
 * Vitest RLS & RBAC Security Boundary Tests: Cross-Branch, Cross-Warehouse & Permission Overrides
 * Feature: 016-sales-management (T067)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesAuthService, SalesAuthError } from '@/modules/sales/services/sales-auth.service';

describe('Security Boundaries: Sales RBAC Scopes & Database RLS Policies', () => {
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let otherCompanyId: bigint;
  let branchAId: bigint;
  let branchBId: bigint;
  let warehouseAId: bigint;
  let warehouseBId: bigint;

  let inactiveEmpId: bigint;
  let otherCompanyEmpId: bigint;
  let branchAEmpId: bigint;
  let warehouseAEmpId: bigint;
  let overrideDeniedEmpId: bigint;

  let salesCreatePermId: string;

  beforeAll(async () => {
    // Ensure any previous isolated COMPANY_MISMATCH test companies are inactive
    await prisma.company.updateMany({
      where: { code: { startsWith: 'ISO-CO-' }, isActive: true },
      data: { isActive: false },
    });

    const company =
      (await prisma.company.findFirst({
        where: { code: 'COMPANY-ENTERPRISE', isActive: true },
      })) ??
      (await prisma.company.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      }));
    companyId = company.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    void uom;

    // Ensure at least two branches and two warehouses exist for Company 1
    const existingBranches = await prisma.branch.findMany({
      where: { companyId, isActive: true },
      orderBy: { id: 'asc' },
    });
    branchAId = existingBranches[0].id;

    if (existingBranches.length > 1) {
      branchBId = existingBranches[1].id;
    } else {
      const b2 = await prisma.branch.create({
        data: {
          companyId,
          branchCode: `SEC-BR-B-${suffix}`,
          name: `Security Branch B ${suffix}`,
          branchTypeId: existingBranches[0].branchTypeId,
          isActive: true,
        },
      });
      branchBId = b2.id;
    }

    const templateWh = await prisma.warehouse.findFirstOrThrow();

    const whA = await prisma.warehouse.findFirst({
      where: { branchId: branchAId },
    });
    if (whA) {
      warehouseAId = whA.id;
    } else {
      const createdWhA = await prisma.warehouse.create({
        data: {
          branchId: branchAId,
          warehouseCode: `SEC-WH-A-${suffix}`,
          name: `Security Warehouse A ${suffix}`,
          warehouseTypeId: templateWh.warehouseTypeId,
          warehouseStatusId: templateWh.warehouseStatusId,
        },
      });
      warehouseAId = createdWhA.id;
    }

    const whB = await prisma.warehouse.findFirst({
      where: { branchId: branchBId },
    });
    if (whB) {
      warehouseBId = whB.id;
    } else {
      const createdWhB = await prisma.warehouse.create({
        data: {
          branchId: branchBId,
          warehouseCode: `SEC-WH-B-${suffix}`,
          name: `Security Warehouse B ${suffix}`,
          warehouseTypeId: templateWh.warehouseTypeId,
          warehouseStatusId: templateWh.warehouseStatusId,
        },
      });
      warehouseBId = createdWhB.id;
    }

    // Create isolated second company + branch for COMPANY_MISMATCH test (isActive: false avoids perturbing single-company queries)
    const otherCo = await prisma.company.create({
      data: {
        code: `ISO-CO-${suffix}`,
        legalName: `Isolated Co LLC ${suffix}`,
        commercialName: `Isolated Co ${suffix}`,
        countryId: company.countryId,
        defaultCurrencyId: company.defaultCurrencyId,
        isActive: false,
      },
    });
    otherCompanyId = otherCo.id;

    const otherCoBranch = await prisma.branch.create({
      data: {
        companyId: otherCompanyId,
        branchCode: `SEC-OTH-BR-${suffix}`,
        name: `Other Co Branch ${suffix}`,
        branchTypeId: existingBranches[0].branchTypeId,
        isActive: false,
      },
    });

    const otherEmp = await prisma.employee.create({
      data: {
        employeeNumber: `SEC-OTH-${suffix}`,
        firstName: 'External',
        lastName: 'User',
        email: `sec.oth.${suffix}@test.local`,
        primaryBranchId: otherCoBranch.id,
        status: 'ACTIVE',
      },
    });
    otherCompanyEmpId = otherEmp.id;

    const inactiveEmp = await prisma.employee.create({
      data: {
        employeeNumber: `SEC-INA-${suffix}`,
        firstName: 'Terminated',
        lastName: 'User',
        email: `sec.ina.${suffix}@test.local`,
        primaryBranchId: branchAId,
        status: 'TERMINATED',
      },
    });
    inactiveEmpId = inactiveEmp.id;

    // Permission + Role for BRANCH/WAREHOUSE scoped tests
    let perm = await prisma.permission.findUnique({
      where: { key: 'sales.orders.create' },
    });
    if (!perm) {
      const salesMod = await prisma.module.findFirstOrThrow();
      perm = await prisma.permission.create({
        data: {
          key: 'sales.orders.create',
          displayName: 'Create Sales Orders',
          moduleId: salesMod.id,
          resource: 'orders',
          action: 'create',
          description: 'Create sales orders',
          isActive: true,
        },
      });
    }
    salesCreatePermId = perm.id;

    const scopedRole = await prisma.role.upsert({
      where: { key: `sales_clerk_scoped_${suffix}` },
      update: { isActive: true },
      create: {
        key: `sales_clerk_scoped_${suffix}`,
        name: `Scoped Sales Clerk ${suffix}`,
        isActive: true,
      },
    });

    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: { roleId: scopedRole.id, permissionId: salesCreatePermId },
      },
      update: {},
      create: { roleId: scopedRole.id, permissionId: salesCreatePermId },
    });

    // Branch A scoped employee
    const branchEmp = await prisma.employee.create({
      data: {
        employeeNumber: `SEC-BRA-${suffix}`,
        firstName: 'BranchA',
        lastName: 'Clerk',
        email: `sec.bra.${suffix}@test.local`,
        primaryBranchId: branchAId,
        status: 'ACTIVE',
      },
    });
    branchAEmpId = branchEmp.id;

    const braAssign = await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: branchAEmpId,
        roleId: scopedRole.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
      },
    });
    await prisma.assignmentScope.create({
      data: {
        assignmentId: braAssign.id,
        scopeType: 'BRANCH',
        branchId: branchAId,
      },
    });

    // Warehouse A scoped employee
    const whEmp = await prisma.employee.create({
      data: {
        employeeNumber: `SEC-WHA-${suffix}`,
        firstName: 'WarehouseA',
        lastName: 'Picker',
        email: `sec.wha.${suffix}@test.local`,
        primaryBranchId: branchAId,
        status: 'ACTIVE',
      },
    });
    warehouseAEmpId = whEmp.id;

    const whaAssign = await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: warehouseAEmpId,
        roleId: scopedRole.id,
        scopeType: 'WAREHOUSE',
        status: 'ACTIVE',
      },
    });
    await prisma.assignmentScope.create({
      data: {
        assignmentId: whaAssign.id,
        scopeType: 'WAREHOUSE',
        warehouseId: warehouseAId,
      },
    });

    // Employee with COMPANY role GRANT + explicit DENY override
    const deniedEmp = await prisma.employee.create({
      data: {
        employeeNumber: `SEC-DENY-${suffix}`,
        firstName: 'Overridden',
        lastName: 'Clerk',
        email: `sec.deny.${suffix}@test.local`,
        primaryBranchId: branchAId,
        status: 'ACTIVE',
      },
    });
    overrideDeniedEmpId = deniedEmp.id;

    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: overrideDeniedEmpId,
        roleId: scopedRole.id,
        scopeType: 'COMPANY',
        status: 'ACTIVE',
      },
    });
    await prisma.userPermissionOverride.create({
      data: {
        employeeId: overrideDeniedEmpId,
        permissionId: salesCreatePermId,
        effect: 'DENY',
        scopeType: 'COMPANY',
        status: 'ACTIVE',
        reason: 'Suspended from creating orders during audit',
        createdById: branchAEmpId,
      },
    });
  });

  afterAll(async () => {
    if (otherCompanyId) {
      await prisma.company.updateMany({
        where: { id: otherCompanyId },
        data: { isActive: false },
      });
    }
  });

  it('enforces fail-closed auth checks for missing, inactive, and cross-company actors', async () => {
    const missing = await salesAuthService.evaluate({
      companyId: companyId.toString(),
      employeeId: null,
      requiredPermission: 'sales.orders.create',
    });
    expect(missing.allowed).toBe(false);
    expect(missing.code).toBe('UNAUTHORIZED');

    const inactive = await salesAuthService.evaluate({
      companyId: companyId.toString(),
      employeeId: inactiveEmpId.toString(),
      requiredPermission: 'sales.orders.create',
    });
    expect(inactive.allowed).toBe(false);
    expect(inactive.code).toBe('EMPLOYEE_INACTIVE');

    const crossCompany = await salesAuthService.evaluate({
      companyId: companyId.toString(),
      employeeId: otherCompanyEmpId.toString(),
      requiredPermission: 'sales.orders.create',
    });
    expect(crossCompany.allowed).toBe(false);
    expect(crossCompany.code).toBe('COMPANY_MISMATCH');
  });

  it('rejects cross-branch and cross-warehouse access while honoring assigned scopes and DENY overrides', async () => {
    const branchAllowed = await salesAuthService.evaluate({
      companyId: companyId.toString(),
      employeeId: branchAEmpId.toString(),
      requiredPermission: 'sales.orders.create',
      branchId: branchAId.toString(),
    });
    expect(branchAllowed.allowed).toBe(true);

    const crossBranchDenied = await salesAuthService.evaluate({
      companyId: companyId.toString(),
      employeeId: branchAEmpId.toString(),
      requiredPermission: 'sales.orders.create',
      branchId: branchBId.toString(),
    });
    expect(crossBranchDenied.allowed).toBe(false);
    expect(crossBranchDenied.code).toBe('SCOPE_DENIED');

    const warehouseAllowed = await salesAuthService.evaluate({
      companyId: companyId.toString(),
      employeeId: warehouseAEmpId.toString(),
      requiredPermission: 'sales.orders.create',
      warehouseId: warehouseAId.toString(),
    });
    expect(warehouseAllowed.allowed).toBe(true);

    const crossWarehouseDenied = await salesAuthService.evaluate({
      companyId: companyId.toString(),
      employeeId: warehouseAEmpId.toString(),
      requiredPermission: 'sales.orders.create',
      warehouseId: warehouseBId.toString(),
    });
    expect(crossWarehouseDenied.allowed).toBe(false);
    expect(crossWarehouseDenied.code).toBe('SCOPE_DENIED');

    await expect(
      salesAuthService.assertAuthorized({
        companyId: companyId.toString(),
        employeeId: overrideDeniedEmpId.toString(),
        requiredPermission: 'sales.orders.create',
      })
    ).rejects.toThrow(SalesAuthError);
  });

  it('confirms PostgreSQL RLS is enabled with active policies on all Phase-2 sales governance tables', async () => {
    const requiredTables = [
      'sales_types',
      'sales_policies',
      'customer_credit_profiles',
      'customer_credit_holds',
      'sales_order_approvals',
      'sales_fulfillments',
      'sales_fulfillment_lines',
      'sales_fulfillment_serials',
      'sales_fulfillment_batches',
      'sales_invoice_allocations',
      'sales_audit_logs',
    ];

    const rlsRows = await prisma.$queryRaw<
      Array<{ tablename: string; rowsecurity: boolean }>
    >`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename = ANY(${requiredTables}::text[])
    `;

    expect(rlsRows).toHaveLength(requiredTables.length);
    for (const row of rlsRows) {
      expect(row.rowsecurity).toBe(true);
    }

    const policyCounts = await prisma.$queryRaw<
      Array<{ tablename: string; policy_count: bigint }>
    >`
      SELECT tablename, COUNT(*) AS policy_count
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = ANY(${requiredTables}::text[])
      GROUP BY tablename
    `;

    expect(policyCounts).toHaveLength(requiredTables.length);
    for (const row of policyCounts) {
      expect(Number(row.policy_count)).toBeGreaterThanOrEqual(1);
    }
  });
});
