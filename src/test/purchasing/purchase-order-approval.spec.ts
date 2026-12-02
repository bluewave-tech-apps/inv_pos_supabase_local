/**
 * Integration Tests: Purchase Order Approval Workflow & State Machine
 * Feature: 008-purchase-order-receiving (US2: T021)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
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
        status: 'ACTIVE',
        isActive: true,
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

  afterAll(async () => {
    const poOrConditions: Array<
      { supplierId: bigint } | { lines: { some: { productId: bigint } } }
    > = [];
    if (supplierId) {
      poOrConditions.push({ supplierId });
    }
    if (productId) {
      poOrConditions.push({ lines: { some: { productId } } });
    }

    const createdPos =
      poOrConditions.length > 0
        ? await prisma.purchaseOrder.findMany({
            where: { OR: poOrConditions },
            select: { id: true },
          })
        : [];
    const poIds = createdPos.map((po) => po.id);
    const poIdStrings = poIds.map((id) => id.toString());

    await prisma.$transaction(async (tx) => {
      if (poIds.length > 0) {
        await tx.securityAuditLog.deleteMany({
          where: {
            targetEntityType: 'PURCHASE_ORDER',
            targetEntityId: { in: poIdStrings },
          },
        });
        await tx.purchaseOrderApproval.deleteMany({
          where: { purchaseOrderId: { in: poIds } },
        });
        await tx.purchaseOrderLine.deleteMany({
          where: { purchaseOrderId: { in: poIds } },
        });
        await tx.purchaseOrder.deleteMany({
          where: { id: { in: poIds } },
        });
      }
      if (productId) {
        await tx.product.deleteMany({ where: { id: productId } });
      }
      if (supplierId) {
        await tx.supplier.deleteMany({ where: { id: supplierId } });
      }
    });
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
      employeeId.toString(),
      companyId.toString()
    );

    expect(returned.status).toBe('DRAFT');
    expect(returned.submittedAt).toBeNull();

    const audit = await prisma.purchaseOrderApproval.findFirst({
      where: { purchaseOrderId: BigInt(po.id), decision: 'RETURNED_FOR_CORRECTION' },
    });
    expect(audit?.comments).toBe('Please verify agreed bulk discount rate');
    expect(audit?.stepNumber).toBe(2);

    const secLog = await prisma.securityAuditLog.findFirst({
      where: {
        targetEntityType: 'PURCHASE_ORDER',
        targetEntityId: po.id,
        eventType: 'PURCHASING_PO_RETURNED_FOR_CORRECTION',
      },
      orderBy: { id: 'desc' },
    });
    expect(secLog).not.toBeNull();
    expect(secLog?.reason).toBe('Please verify agreed bulk discount rate');

    const fetched = await poService.getPurchaseOrderById(po.id, companyId.toString());
    expect(fetched?.approvals?.map((a) => a.decision)).toEqual([
      'SUBMITTED',
      'RETURNED_FOR_CORRECTION',
    ]);
  });

  it('3b. Rejects returnForCorrection with short/blank comments, wrong status, or wrong tenant', async () => {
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

    await expect(
      poService.returnForCorrection(po.id, 'Please fix', employeeId.toString(), companyId.toString())
    ).rejects.toThrow(/Only PENDING_APPROVAL purchase orders can be returned/i);

    await poService.submitPurchaseOrder(po.id, 'Submit', employeeId.toString(), companyId.toString());

    await expect(
      poService.returnForCorrection(po.id, '  ab  ', employeeId.toString(), companyId.toString())
    ).rejects.toThrow(/at least 3 characters/i);

    await expect(
      poService.returnForCorrection(po.id, 'Wrong tenant check', employeeId.toString(), '999999999')
    ).rejects.toThrow(/Purchase Order not found/i);
  });

  it('3c. Updates returned DRAFT PO, blocks edits when PENDING_APPROVAL, and preserves full multi-cycle audit trail', async () => {
    const po = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: warehouseId.toString(),
      supplierId: supplierId.toString(),
      orderDate: '2026-11-09',
      paymentTerms: 'Net 15',
      lines: [
        {
          lineNumber: 1,
          productId: productId.toString(),
          purchaseUomId: uomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '10.0000',
          unitPrice: '100.0000',
          taxRatePercent: '14.0000',
        },
      ],
    });

    await poService.submitPurchaseOrder(po.id, 'Initial submission', employeeId.toString(), companyId.toString());
    await poService.returnForCorrection(
      po.id,
      'Increase quantity to 25 and update terms to Net 30',
      employeeId.toString(),
      companyId.toString()
    );

    const edited = await poService.updateDraftPurchaseOrder(
      {
        companyId: companyId.toString(),
        purchaseOrderId: po.id,
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        supplierId: supplierId.toString(),
        orderDate: '2026-11-09',
        paymentTerms: 'Net 30',
        notes: 'Corrected per manager feedback',
        lines: [
          {
            lineNumber: 1,
            productId: productId.toString(),
            purchaseUomId: uomId.toString(),
            conversionFactor: '1.000000',
            orderedQuantity: '25.0000',
            unitPrice: '100.0000',
            taxRatePercent: '14.0000',
          },
        ],
      },
      employeeId.toString()
    );

    expect(edited.status).toBe('DRAFT');
    expect(edited.paymentTerms).toBe('Net 30');
    expect(edited.notes).toBe('Corrected per manager feedback');
    expect(edited.lines[0].orderedQuantity).toBe('25.0000');
    expect(Number(edited.grandTotal)).toBe(2850);

    await poService.submitPurchaseOrder(
      po.id,
      'Resubmitted with updated quantity',
      employeeId.toString(),
      companyId.toString()
    );

    await expect(
      poService.updateDraftPurchaseOrder(
        {
          companyId: companyId.toString(),
          purchaseOrderId: po.id,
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
              unitPrice: '100.0000',
            },
          ],
        },
        employeeId.toString()
      )
    ).rejects.toThrow(/Only DRAFT purchase orders can be edited/i);

    const approved = await poService.approvePurchaseOrder(
      po.id,
      'Approved after correction',
      employeeId.toString(),
      companyId.toString()
    );

    expect(approved.status).toBe('APPROVED');
    expect(approved.approvals?.map((a) => ({ step: a.stepNumber, decision: a.decision }))).toEqual([
      { step: 1, decision: 'SUBMITTED' },
      { step: 2, decision: 'RETURNED_FOR_CORRECTION' },
      { step: 3, decision: 'SUBMITTED' },
      { step: 4, decision: 'APPROVED' },
    ]);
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
