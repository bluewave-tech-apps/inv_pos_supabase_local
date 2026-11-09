/**
 * Integration Tests: Purchase Order Approval Workflow & State Machine
 * Feature: 008-purchase-order-receiving (US2: T021)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';

describe('US2: Purchase Order Approval Workflow & State Machine', () => {
  const poService = new PurchaseOrderService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let supplierId: bigint;
  let productId: bigint;
  let uomId: bigint;
  let employeeId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId: company.id, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    warehouseId = branch.warehouses[0].id;

    let employee = await prisma.employee.findFirst({
      where: { status: 'ACTIVE' },
    });
    if (!employee) {
      employee = await prisma.employee.findFirstOrThrow();
    }
    employeeId = employee.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const supplier = await prisma.supplier.create({
      data: {
        companyId: company.id,
        code: `SUP-APP-${suffix}`,
        name: `Approval Test Supplier ${suffix}`,
      },
    });
    supplierId = supplier.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId: company.id } });
    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        productCode: `PRD-APP-${suffix}`,
        name: `Approval Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uom.id,
        primarySku: `SKU-APP-${suffix}`,
      },
    });
    productId = product.id;
  });

  it('1. Submits DRAFT PO to PENDING_APPROVAL and records submission audit log', async () => {
    const po = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          productId: productId.toString(),
          purchaseUomId: uomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '20.0000',
          unitPrice: '100.0000',
        },
      ],
    });

    expect(po.status).toBe('DRAFT');

    const submitted = await poService.submitPurchaseOrder(
      po.id,
      'Ready for manager review',
      employeeId.toString()
    );

    expect(submitted.status).toBe('PENDING_APPROVAL');
    expect(submitted.submittedAt).not.toBeNull();

    const audit = await prisma.purchaseOrderApproval.findFirst({
      where: { purchaseOrderId: BigInt(po.id), decision: 'SUBMITTED' },
    });
    expect(audit).not.toBeNull();
    expect(audit?.comments).toBe('Ready for manager review');
  });

  it('2. Disallows approving a DRAFT PO directly', async () => {
    const po = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          productId: productId.toString(),
          purchaseUomId: uomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '10.0000',
          unitPrice: '50.0000',
        },
      ],
    });

    await expect(poService.approvePurchaseOrder(po.id)).rejects.toThrow(
      /Only PENDING_APPROVAL purchase orders can be approved/i
    );
  });

  it('3. Returns PENDING_APPROVAL PO for correction back to DRAFT', async () => {
    const po = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          productId: productId.toString(),
          purchaseUomId: uomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '15.0000',
          unitPrice: '80.0000',
        },
      ],
    });

    await poService.submitPurchaseOrder(po.id);

    const returned = await poService.returnForCorrection(
      po.id,
      'Please verify agreed bulk discount rate',
      employeeId.toString()
    );

    expect(returned.status).toBe('DRAFT');

    const audit = await prisma.purchaseOrderApproval.findFirst({
      where: { purchaseOrderId: BigInt(po.id), decision: 'RETURNED_FOR_CORRECTION' },
    });
    expect(audit?.comments).toBe('Please verify agreed bulk discount rate');
  });

  it('4. Approves PENDING_APPROVAL PO and unlocks eligibility for goods receiving', async () => {
    const po = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          productId: productId.toString(),
          purchaseUomId: uomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '30.0000',
          unitPrice: '120.0000',
        },
      ],
    });

    await poService.submitPurchaseOrder(po.id);

    const approved = await poService.approvePurchaseOrder(
      po.id,
      'Budget approved by Procurement Director',
      employeeId.toString()
    );

    expect(approved.status).toBe('APPROVED');
    expect(approved.approvedAt).not.toBeNull();
    expect(approved.approvedByEmployeeId).toBe(employeeId.toString());
  });

  it('5. Rejects PENDING_APPROVAL PO and records mandatory rejection reason', async () => {
    const po = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      lines: [
        {
          lineNumber: 1,
          productId: productId.toString(),
          purchaseUomId: uomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '5.0000',
          unitPrice: '200.0000',
        },
      ],
    });

    await poService.submitPurchaseOrder(po.id);

    const rejected = await poService.rejectPurchaseOrder(
      po.id,
      'Supplier price exceeds approved catalog budget',
      employeeId.toString()
    );

    expect(rejected.status).toBe('REJECTED');
    expect(rejected.closureReason).toBe('Supplier price exceeds approved catalog budget');
  });
});
