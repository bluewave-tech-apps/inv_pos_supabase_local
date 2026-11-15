/**
 * Vitest Integration Tests: US1 - Commercial Sales Order Lifecycle
 * Feature: 016-sales-management (T020)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { salesPolicyService } from '@/modules/sales/services/sales-policy.service';
import { salesOrderService } from '@/modules/sales/services/sales-order.service';
import { salesApprovalService } from '@/modules/sales/services/sales-approval.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US1: Commercial Sales Order Lifecycle, Policies, Approvals & Reservations', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let creatorEmpId: bigint;
  let managerEmpId: bigint;
  let itemId: bigint;
  let customerId: string;
  let highDiscountOrderId: string;
  let highDiscountApprovalId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseId = branch.warehouses[0].id;

    const emp1 = await prisma.employee.findFirst({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    });
    if (emp1) {
      creatorEmpId = emp1.id;
    } else {
      const createdEmp = await prisma.employee.create({
        data: {
          employeeNumber: `REP-${suffix}`,
          firstName: 'Sales',
          lastName: `Rep${suffix}`,
          email: `sales.rep.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      creatorEmpId = createdEmp.id;
    }

    const existingEmp2 = await prisma.employee.findFirst({
      where: { status: 'ACTIVE', primaryBranch: { companyId }, id: { not: creatorEmpId } },
    });
    if (existingEmp2) {
      managerEmpId = existingEmp2.id;
    } else {
      const createdMgr = await prisma.employee.create({
        data: {
          employeeNumber: `MGR-${suffix}`,
          firstName: 'Sales',
          lastName: `Manager${suffix}`,
          email: `sales.mgr.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      managerEmpId = createdMgr.id;
    }

    const salesRepRole = await prisma.role.findFirst({ where: { key: 'sales_representative' } });
    if (salesRepRole) {
      const hasAssignment = await prisma.employeeRoleAssignment.findFirst({
        where: { employeeId: creatorEmpId, roleId: salesRepRole.id, status: 'ACTIVE' },
      });
      if (!hasAssignment) {
        await prisma.employeeRoleAssignment.create({
          data: {
            employeeId: creatorEmpId,
            roleId: salesRepRole.id,
            scopeType: 'COMPANY',
            status: 'ACTIVE',
          },
        });
      }
    }

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-016-${suffix}`,
        name: `Commercial Gadget ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-016-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-016-${suffix}`,
        variantName: 'Standard',
        sku: `VSKU-016-${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-016-${suffix}`,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    });
    itemId = invItem.id;

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED',
        referenceId: `SO-016-${suffix}`,
        idempotencyKey: `SO-016-SEED-${suffix}`,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '100.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '15.0000',
          },
        ],
      },
      creatorEmpId.toString()
    );

    const customer = await customerService.createCustomer({
      companyId: companyId.toString(),
      code: `CUST-016-${suffix}`,
      name: `Alpha B2B Buyer ${suffix}`,
      creditLimit: '50000.0000',
      paymentTermsDays: 30,
    });
    customerId = customer.id;
  });

  it('1. Resolves seeded effective sales policy (CASH vs company fallback)', async () => {
    const policy = await salesPolicyService.resolveEffectivePolicy({
      companyId,
      salesTypeCode: 'CASH',
    });
    expect(policy).toBeDefined();
    expect(policy.salesTypeCode).toBe('CASH');
    expect(Number(policy.maxUnapprovedDiscountPercent)).toBe(10);
  });

  it('2. Drafts a sales order with server-side tax/discount math & product snapshot', async () => {
    const order = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        customerId,
        branchId: branchId.toString(),
        channel: 'B2B_WHOLESALE',
        applyPromotions: false,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseId.toString(),
            orderedQuantity: '10.0000',
            unitPrice: '50.0000',
            discountPercent: '5.00',
            taxRate: '14.00',
          },
        ],
      },
      creatorEmpId.toString()
    );

    expect(order.status).toBe('DRAFT');
    expect(order.approvalStatus).toBe('NONE');
    expect(order.subtotal).toBe('500.0000');
    expect(order.discountTotal).toBe('25.0000');
    // Taxable = 475, Tax 14% = 66.5, Grand total = 541.5000
    expect(order.taxTotal).toBe('66.5000');
    expect(order.grandTotal).toBe('541.5000');
    expect(order.lines[0].itemSku).toBe(`VSKU-016-${suffix}`);

    // Draft order can be edited prior to confirmation
    const updated = await salesOrderService.updateDraftOrder(
      {
        salesOrderId: order.id,
        notes: 'Updated draft notes',
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseId.toString(),
            orderedQuantity: '12.0000',
            unitPrice: '50.0000',
            discountPercent: '5.00',
            taxRate: '14.00',
          },
        ],
      },
      creatorEmpId.toString()
    );
    expect(updated.subtotal).toBe('600.0000');
    expect(updated.notes).toBe('Updated draft notes');
  });

  it('3. Transitions order exceeding discount threshold to PENDING_APPROVAL and enforces dual-control approval', async () => {
    const order = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        customerId,
        branchId: branchId.toString(),
        channel: 'B2B_WHOLESALE',
        applyPromotions: false,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseId.toString(),
            orderedQuantity: '10.0000',
            unitPrice: '100.0000',
            discountPercent: '25.00',
            taxRate: '14.00',
          },
        ],
      },
      creatorEmpId.toString()
    );

    highDiscountOrderId = order.id;
    expect(order.status).toBe('PENDING_APPROVAL');
    expect(order.approvalStatus).toBe('PENDING');

    // Cannot confirm while pending approval
    await expect(
      salesOrderService.confirmSalesOrder(
        { salesOrderId: order.id, enforceChannelRules: false },
        creatorEmpId.toString()
      )
    ).rejects.toThrow(/pending manager approval/i);

    const detailed = await salesOrderService.getSalesOrderById(order.id);
    expect(detailed.approvals.length).toBeGreaterThanOrEqual(1);
    highDiscountApprovalId = detailed.approvals[0].id;

    // Creator cannot self-approve (dual-control invariant)
    await expect(
      salesApprovalService.decideApproval({
        approvalId: highDiscountApprovalId,
        decidedByEmployeeId: creatorEmpId,
        decision: 'APPROVED',
      })
    ).rejects.toThrow(/Dual-control/i);

    // Manager approves exception
    const approved = await salesApprovalService.decideApproval({
      approvalId: highDiscountApprovalId,
      decidedByEmployeeId: managerEmpId,
      decision: 'APPROVED',
      decisionNotes: 'Strategic customer approved',
    });
    expect(approved.status).toBe('APPROVED');
  });

  it('4. Confirms approved order, creates stock_reservations, increments stock_balances.reservedQuantity, and writes sales_audit_logs', async () => {
    const confirmed = await salesOrderService.confirmSalesOrder(
      {
        salesOrderId: highDiscountOrderId,
        enforceChannelRules: false,
      },
      managerEmpId.toString()
    );

    expect(confirmed.status).toBe('CONFIRMED');
    expect(confirmed.lines[0].reservedQuantity).toBe('10.0000');

    const stockBalance = await prisma.stockBalance.findFirstOrThrow({
      where: { inventoryItemId: itemId, warehouseId },
    });
    expect(Number(stockBalance.quantityReserved)).toBeGreaterThanOrEqual(10);

    const reservations = await prisma.stockReservation.findMany({
      where: { companyId, referenceId: confirmed.orderNumber, status: 'ACTIVE' },
    });
    expect(reservations.length).toBe(1);

    const audits = await prisma.salesAuditLog.findMany({
      where: { companyId, entityName: 'sales_orders', entityId: BigInt(confirmed.id) },
    });
    expect(audits.some((a) => a.action === 'CREATE')).toBe(true);
    expect(audits.some((a) => a.action === 'CONFIRM')).toBe(true);
  });
});
