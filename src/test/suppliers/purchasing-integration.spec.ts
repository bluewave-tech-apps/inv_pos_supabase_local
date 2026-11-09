/**
 * Integration Tests: Purchasing & Goods Receipt Integration Safety
 * Feature: 009-supplier-management (US9: T055)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';
import { SupplierService } from '@/modules/suppliers/services/supplier.service';
import { SupplierStatus } from '@/modules/suppliers/types/supplier.types';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service';
import { SupplierPurchasingService } from '@/modules/suppliers/services/supplier-purchasing.service';

describe('US9: Purchase Order & Goods Receipt Integration Safety', () => {
  const supplierService = new SupplierService();
  const poService = new PurchaseOrderService();
  const receiveService = new PurchaseReceiveService();
  const supplierPurchasingService = new SupplierPurchasingService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let employeeId: bigint;
  let productId: bigint;
  let baseUomId: bigint;
  let activeSupplierId: bigint;
  let suspendedSupplierId: bigint;
  let blockedSupplierId: bigint;
  let inFlightPoId: bigint;
  let inFlightPoNumber: string;
  let inFlightPoLineId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    // 1. Company & Branch & Warehouse
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({ where: { companyId } });
    branchId = branch.id;

    const warehouse = await prisma.warehouse.findFirstOrThrow({ where: { branchId } });
    warehouseId = warehouse.id;

    // 2. Employee
    const employee = await prisma.employee.findFirstOrThrow({
      where: { primaryBranch: { companyId } },
    });
    employeeId = employee.id;

    // 3. Product & Base UOM
    const baseUom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    baseUomId = baseUom.id;
    const category = await prisma.productCategory.findFirstOrThrow();

    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-INT-${suffix}`,
        name: `Integration Test Product ${suffix}`,
        categoryId: category.id,
        baseUomId: baseUom.id,
        primarySku: `SKU-INT-${suffix}`,
      },
    });
    productId = product.id;

    // 4. Create Active Supplier
    const sActive = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-ACT-${suffix}`,
        name: `Active Integration Supplier ${suffix}`,
      },
      employeeId.toString()
    );
    activeSupplierId = BigInt(sActive.id);
    await supplierService.transitionStatus(
      {
        supplierId: sActive.id,
        toStatus: SupplierStatus.PENDING_APPROVAL,
        reason: 'Submit for review',
      },
      employeeId.toString()
    );
    await supplierService.transitionStatus(
      {
        supplierId: sActive.id,
        toStatus: SupplierStatus.ACTIVE,
        reason: 'Vendor verified and active',
      },
      employeeId.toString()
    );

    // 5. Create Suspended Supplier
    const sSusp = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-SUS-${suffix}`,
        name: `Suspended Integration Supplier ${suffix}`,
      },
      employeeId.toString()
    );
    suspendedSupplierId = BigInt(sSusp.id);
    await supplierService.transitionStatus(
      {
        supplierId: sSusp.id,
        toStatus: SupplierStatus.PENDING_APPROVAL,
        reason: 'Submit for review',
      },
      employeeId.toString()
    );
    await supplierService.transitionStatus(
      {
        supplierId: sSusp.id,
        toStatus: SupplierStatus.ACTIVE,
        reason: 'Vendor initial activation',
      },
      employeeId.toString()
    );

    // Create an approved PO for the suspended vendor before suspending it (in-flight order)
    const draftPo = await poService.createPurchaseOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        supplierId: suspendedSupplierId.toString(),
        orderDate: new Date().toISOString().split('T')[0],
        lines: [
          {
            lineNumber: 1,
            productId: productId.toString(),
            orderedQuantity: '10.0000',
            purchaseUomId: baseUomId.toString(),
            conversionFactor: '1.000000',
            unitPrice: '10.0000',
          },
        ],
      },
      employeeId.toString()
    );
    const inFlightPo = await prisma.purchaseOrder.update({
      where: { id: BigInt(draftPo.id) },
      data: { status: 'APPROVED' },
      include: { lines: true },
    });
    inFlightPoId = inFlightPo.id;
    inFlightPoLineId = inFlightPo.lines[0].id;

    // Now suspend the vendor
    await supplierService.transitionStatus(
      {
        supplierId: sSusp.id,
        toStatus: SupplierStatus.SUSPENDED,
        reason: 'Temporary suspension for quality audit',
      },
      employeeId.toString()
    );

    // 6. Create Blocked Supplier (start active, create order, then block)
    const sBlock = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-BLK-${suffix}`,
        name: `Blocked Integration Supplier ${suffix}`,
      },
      employeeId.toString()
    );
    blockedSupplierId = BigInt(sBlock.id);
    await supplierService.transitionStatus(
      {
        supplierId: sBlock.id,
        toStatus: SupplierStatus.PENDING_APPROVAL,
        reason: 'Submit for review',
      },
      employeeId.toString()
    );
    await supplierService.transitionStatus(
      {
        supplierId: sBlock.id,
        toStatus: SupplierStatus.ACTIVE,
        reason: 'Initial activation',
      },
      employeeId.toString()
    );

    // Create an approved PO for the blocked vendor before blocking it
    const bDraft = await poService.createPurchaseOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        supplierId: blockedSupplierId.toString(),
        orderDate: new Date().toISOString().split('T')[0],
        lines: [
          {
            lineNumber: 1,
            productId: productId.toString(),
            orderedQuantity: '5.0000',
            purchaseUomId: baseUomId.toString(),
            conversionFactor: '1.000000',
            unitPrice: '10.0000',
          },
        ],
      },
      employeeId.toString()
    );
    await prisma.purchaseOrder.update({
      where: { id: BigInt(bDraft.id) },
      data: { status: 'APPROVED' },
    });

    // Now block the supplier
    await supplierService.transitionStatus(
      {
        supplierId: sBlock.id,
        toStatus: SupplierStatus.BLOCKED,
        reason: 'Vendor blocked for legal breach',
      },
      employeeId.toString()
    );
  });

  it('allows PO creation for an ACTIVE supplier', async () => {
    const po = await poService.createPurchaseOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        supplierId: activeSupplierId.toString(),
        orderDate: new Date().toISOString().split('T')[0],
        lines: [
          {
            lineNumber: 1,
            productId: productId.toString(),
            orderedQuantity: '5.0000',
            purchaseUomId: baseUomId.toString(),
            conversionFactor: '1.000000',
            unitPrice: '20.0000',
          },
        ],
      },
      employeeId.toString()
    );

    expect(po.id).toBeDefined();
    expect(po.supplierId).toBe(activeSupplierId.toString());
  });

  it('blocks creation of new Purchase Orders for a SUSPENDED supplier', async () => {
    await expect(
      poService.createPurchaseOrder(
        {
          companyId: companyId.toString(),
          branchId: branchId.toString(),
          warehouseId: warehouseId.toString(),
          supplierId: suspendedSupplierId.toString(),
          orderDate: new Date().toISOString().split('T')[0],
          lines: [
            {
              lineNumber: 1,
              productId: productId.toString(),
              orderedQuantity: '5.0000',
              purchaseUomId: baseUomId.toString(),
              conversionFactor: '1.000000',
              unitPrice: '20.0000',
            },
          ],
        },
        employeeId.toString()
      )
    ).rejects.toThrow(/suspended|prohibited/i);
  });

  it('allows dock receiving for pre-existing approved orders from a SUSPENDED supplier', async () => {
    const receipt = await receiveService.createPurchaseReceipt(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        supplierId: suspendedSupplierId.toString(),
        purchaseOrderId: inFlightPoId.toString(),
        receivedDate: new Date().toISOString().split('T')[0],
        deliveryNoteNumber: `DN-${suffix}`,
        lines: [
          {
            lineNumber: 1,
            purchaseOrderLineId: inFlightPoLineId.toString(),
            productId: productId.toString(),
            receivingUomId: baseUomId.toString(),
            receivedQuantity: '10.0000',
            conversionFactorSnapshot: '1.000000',
            actualSupplierPriceBase: '10.0000',
          },
        ],
      },
      employeeId.toString()
    );

    expect(receipt.id).toBeDefined();
    expect(receipt.supplierId).toBe(suspendedSupplierId.toString());
  });

  it('strictly blocks dock goods receiving for a BLOCKED supplier', async () => {
    // Retrieve approved order created prior to blocking
    const blockedPo = await prisma.purchaseOrder.findFirstOrThrow({
      where: { supplierId: blockedSupplierId },
      include: { lines: true },
    });

    await expect(
      receiveService.createPurchaseReceipt(
        {
          companyId: companyId.toString(),
          branchId: branchId.toString(),
          warehouseId: warehouseId.toString(),
          supplierId: blockedSupplierId.toString(),
          purchaseOrderId: blockedPo.id.toString(),
          receivedDate: new Date().toISOString().split('T')[0],
          lines: [
            {
              lineNumber: 1,
              purchaseOrderLineId: blockedPo.lines[0].id.toString(),
              productId: productId.toString(),
              receivingUomId: baseUomId.toString(),
              receivedQuantity: '5.0000',
              conversionFactorSnapshot: '1.000000',
              actualSupplierPriceBase: '10.0000',
            },
          ],
        },
        employeeId.toString()
      )
    ).rejects.toThrow(/BLOCKED.*Dock receiving.*strictly prohibited/i);
  });

  it('queries scoped supplier POs and receipts through SupplierPurchasingService', async () => {
    const orders = await supplierPurchasingService.getSupplierPurchaseOrders(
      activeSupplierId,
      companyId
    );
    expect(orders.length).toBeGreaterThan(0);

    const metrics = await supplierPurchasingService.getSupplierPurchasingMetrics(
      activeSupplierId,
      companyId
    );
    expect(metrics.totalOrdersCount).toBeGreaterThanOrEqual(1);
  });
});
