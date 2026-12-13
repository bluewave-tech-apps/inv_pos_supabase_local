/**
 * Vitest Integration Tests: US2 - Seamless POS Operational Checkout
 * Feature: 016-sales-management (T028)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { posCheckoutService } from '@/modules/pos/services/pos-checkout.service';
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service';
import { TaxResolutionService } from '@/modules/taxes/services/tax-resolution.service';

describe('US2: POS Seamless Checkout & Unified SalesOrder Integration', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let cashierEmployeeId: bigint;
  let pieceUomId: bigint;
  let itemId: bigint;
  let terminalId: string;
  let sessionId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branchType = await prisma.branchType.findFirstOrThrow();
    const warehouseType = await prisma.warehouseType.findFirstOrThrow();
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow({
      where: { code: 'ACTIVE' },
    });

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-016P-${suffix}`,
        name: `POS 016 Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    });
    branchId = branch.id;

    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `STR-016P-${suffix}`,
        name: `POS 016 Store ${suffix}`,
        currencyId: company.defaultCurrencyId || 1,
        phone: '+201000000099',
        email: `pos016-${suffix}@store.local`,
      },
    });

    const warehouse = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH-016P-${suffix}`,
        name: `POS 016 Warehouse ${suffix}`,
      },
    });
    warehouseId = warehouse.id;

    await prisma.storeWarehouse.create({
      data: {
        storeId: store.id,
        warehouseId,
        isDefaultSalesSource: true,
        approvalStatus: 'APPROVED',
        priority: 1,
        isActive: true,
      },
    });

    let cashier = await prisma.employee.findFirst({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    });
    if (!cashier) {
      cashier = await prisma.employee.create({
        data: {
          employeeNumber: `CSH-016-${suffix}`,
          firstName: 'Counter',
          lastName: `Cashier${suffix}`,
          email: `cashier016.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
    }
    cashierEmployeeId = cashier.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    pieceUomId = uom.id;
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-POS16-${suffix}`,
        name: `Counter SKU ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUomId,
        primarySku: `SKU-POS16-${suffix}`,
      },
    });
    const tt = await prisma.taxType.findFirstOrThrow();
    const tc = await prisma.taxCategory.findFirstOrThrow();
    const vat10 = await TaxManagementService.createTax(
      companyId,
      {
        code: `VAT10_P16_${suffix}`.slice(0, 40),
        name: 'POS 10% Tax',
        taxTypeId: tt.id,
        taxCategoryId: tc.id,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
        initialRate: { rate: '10', effectiveFrom: '2026-01-01' },
      },
      cashierEmployeeId
    );
    await TaxResolutionService.saveProductTaxAssignments(
      companyId,
      prod.id.toString(),
      { assignments: [{ taxId: vat10.id, priority: 10, isActive: true }] },
      cashierEmployeeId
    );
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-POS16-${suffix}`,
        variantName: 'Counter',
        sku: `VSKU-POS16-${suffix}`,
        baseUomId: pieceUomId,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-POS16-${suffix}`,
        stockUomId: pieceUomId,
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
        referenceId: `SEED-POS16-${suffix}`,
        idempotencyKey: `SEED-POS16-KEY-${suffix}`,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '25.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '12.0000',
          },
        ],
      },
      cashierEmployeeId.toString()
    );

    const terminal = await posTerminalService.createTerminal({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      storeId: store.id,
      defaultWarehouseId: warehouseId.toString(),
      code: `TERM16-${suffix}`,
      name: `POS Terminal ${suffix}`,
      isActive: true,
    });
    terminalId = terminal.id;

    await prisma.posSetting.create({
      data: {
        companyId,
        scopeType: 'POS_TERMINAL',
        posTerminalId: terminalId,
        settingGroup: 'CHECKOUT',
        settingKey: 'require_price_list',
        settingValue: false,
        updatedByEmployeeId: cashierEmployeeId,
      },
    });

    const session = await prisma.posSession.create({
      data: {
        companyId,
        terminalId,
        cashierEmployeeId,
        openingFloat: 100.0,
        expectedCash: 100.0,
        status: 'OPEN',
      },
    });
    sessionId = session.id.toString();
  });

  it('1. Coordinates POS checkout creating COMPLETED SalesOrder, POSTED SalesInvoice, GOODS_ISSUE stock deduction & split payments', async () => {
    const result = await posCheckoutService.checkout(
      {
        posTerminalId: terminalId,
        posSessionId: sessionId,
        customerId: null, // Anonymous walk-in checkout
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `POS16-CHK-${suffix}`,
        items: [
          {
            inventoryItemId: itemId.toString(),
            quantity: '4.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '10.00', // 200 + 20 = 220
          },
        ],
        payments: [
          { paymentMethod: 'CASH', amount: '120.0000' },
          { paymentMethod: 'CARD', amount: '100.0000', paymentReference: `CARD-${suffix}` },
        ],
      },
      cashierEmployeeId.toString()
    );

    expect(result.success).toBe(true);
    expect(result.status).toBe('POSTED');
    expect(result.paymentStatus).toBe('PAID');
    expect(result.totalAmount).toBe('220.0000');
    expect(result.salesOrderId).toBeDefined();
    expect(result.salesOrderNumber).toBeDefined();

    // Verify linked SalesOrder is COMPLETED + FULFILLED + PAID
    const order = await prisma.salesOrder.findUniqueOrThrow({
      where: { id: BigInt(result.salesOrderId) },
      include: { lines: true },
    });
    expect(order.status).toBe('COMPLETED');
    expect(order.fulfillmentStatus).toBe('FULFILLED');
    expect(order.paymentStatus).toBe('PAID');
    expect(order.salesChannel).toBe('POS');
    expect(order.lines[0].invoicedQuantity.toString()).toBe('4');

    // Verify SalesInvoice links to SalesOrder & Allocations exist
    const invoice = await prisma.salesInvoice.findUniqueOrThrow({
      where: { id: BigInt(result.invoiceId) },
      include: { allocations: true },
    });
    expect(invoice.salesOrderId).toBe(order.id);
    expect(invoice.allocations.length).toBe(1);

    // Verify stock deducted from POS warehouse (25 - 4 = 21)
    const sb = await prisma.stockBalance.findFirstOrThrow({
      where: { inventoryItemId: itemId, warehouseId },
    });
    expect(Number(sb.quantityOnHand)).toBe(21);

    // Verify SalesAuditLog written
    const audits = await prisma.salesAuditLog.findMany({
      where: { companyId, entityName: 'sales_orders', entityId: order.id },
    });
    expect(audits.length).toBeGreaterThanOrEqual(1);
  });

  it('2. Replays idempotently without duplicate orders or double stock deduction', async () => {
    const replay = await posCheckoutService.checkout(
      {
        posTerminalId: terminalId,
        posSessionId: sessionId,
        customerId: null,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `POS16-CHK-${suffix}`,
        items: [
          {
            inventoryItemId: itemId.toString(),
            quantity: '4.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '10.00',
          },
        ],
        payments: [
          { paymentMethod: 'CASH', amount: '120.0000' },
          { paymentMethod: 'CARD', amount: '100.0000', paymentReference: `CARD-${suffix}` },
        ],
      },
      cashierEmployeeId.toString()
    );

    expect(replay.isIdempotentReplay).toBe(true);
    expect(replay.salesOrderId).toBeDefined();

    const sb = await prisma.stockBalance.findFirstOrThrow({
      where: { inventoryItemId: itemId, warehouseId },
    });
    expect(Number(sb.quantityOnHand)).toBe(21);
  });
});
