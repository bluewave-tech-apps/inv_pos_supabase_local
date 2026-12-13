/**
 * Unit & Integration Tests: POS Checkout, Multi-Tender Payment, Atomic Stock Deduction & Idempotency
 * Feature: 010-transactions-management (US1: T012)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service';
import { posSalesService } from '@/modules/pos/services/pos-sales.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service';
import { TaxResolutionService } from '@/modules/taxes/services/tax-resolution.service';

describe('US1: POS Checkout, Multi-Tender Settlement & Atomic Stock Deduction', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let storeId: string;
  let cashierEmployeeId: bigint;
  let managerEmployeeId: bigint;
  let pieceUomId: bigint;
  let item1Id: bigint;
  let item2Id: bigint;
  let terminalId: string;
  let sessionId: string;
  let vipCustomerId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({
      where: { isActive: true, code: { notIn: ['STORE-TEST-CO', 'TEST-BRANCH-MGT-CO', 'TEST-ORG-CO'] } },
      orderBy: { id: 'asc' },
    });
    companyId = company.id;

    const branchType = await prisma.branchType.findFirstOrThrow();
    const warehouseType = await prisma.warehouseType.findFirstOrThrow();
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow({
      where: { code: 'ACTIVE' },
    });

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-CHK-${suffix}`,
        name: `POS Checkout Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    });
    branchId = branch.id;

    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `STR-POS-${suffix}`,
        name: `POS Retail Store ${suffix}`,
        currencyId: company.defaultCurrencyId || 1,
        phone: '+201000000001',
        email: `pos-${suffix}@store.local`,
      },
    });
    storeId = store.id;

    const warehouse = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH-CHK-${suffix}`,
        name: `POS Checkout WH ${suffix}`,
      },
    });
    warehouseId = warehouse.id;

    await prisma.storeWarehouse.create({
      data: {
        storeId,
        warehouseId,
        isDefaultSalesSource: true,
        approvalStatus: 'APPROVED',
        priority: 1,
        isActive: true,
      },
    });

    let employees = await prisma.employee.findMany({
      where: { status: 'ACTIVE' },
      take: 2,
    });
    if (employees.length < 2) {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-POS-${suffix}`,
          firstName: 'Cashier',
          lastName: 'One',
          email: `cashier-${suffix}@store.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      employees = [...employees, emp];
    }
    cashierEmployeeId = employees[0].id;
    managerEmployeeId = employees.length > 1 ? employees[1].id : employees[0].id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    pieceUomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const tt = await prisma.taxType.findFirstOrThrow();
    const tc = await prisma.taxCategory.findFirstOrThrow();
    const vat10 = await TaxManagementService.createTax(
      companyId,
      {
        code: `VAT10_CHK_${suffix}`.slice(0, 40),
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

    // Create 2 stockable items and seed 20 units each in warehouse
    const createTestItem = async (idx: number) => {
      const prod = await prisma.product.create({
        data: {
          companyId,
          productCode: `PRD-POS-${idx}-${suffix}`,
          name: `POS Product ${idx} ${suffix}`,
          categoryId: cat.id,
          productType: 'STOCKABLE',
          status: 'ACTIVE',
          baseUomId: pieceUomId,
          primarySku: `SKU-POS-${idx}-${suffix}`,
        },
      });
      if (idx === 1) {
        await TaxResolutionService.saveProductTaxAssignments(
          companyId,
          prod.id.toString(),
          { assignments: [{ taxId: vat10.id, priority: 10, isActive: true }] },
          cashierEmployeeId
        );
      }
      const variant = await prisma.productVariant.create({
        data: {
          productId: prod.id,
          companyId,
          variantCode: `VAR-POS-${idx}-${suffix}`,
          variantName: `Default ${idx}`,
          sku: `VSKU-POS-${idx}-${suffix}`,
          baseUomId: pieceUomId,
          isActive: true,
        },
      });
      const invItem = await prisma.inventoryItem.create({
        data: {
          companyId,
          productVariantId: variant.id,
          inventoryCode: `INV-POS-${idx}-${suffix}`,
          stockUomId: pieceUomId,
          status: 'ACTIVE',
        },
      });

      await stockEngine.postTransaction(
        {
          companyId: companyId.toString(),
          warehouseId: warehouseId.toString(),
          transactionType: 'OPENING_BALANCE',
          referenceType: 'INITIAL_SEED',
          referenceId: `SEED-POS-${idx}-${suffix}`,
          idempotencyKey: `SEED-POS-KEY-${idx}-${suffix}`,
          lines: [
            {
              inventoryItemId: invItem.id.toString(),
              warehouseId: warehouseId.toString(),
              quantity: '20.0000',
              direction: 'IN',
              stockStatus: 'AVAILABLE',
              unitCost: '15.0000',
            },
          ],
        },
        cashierEmployeeId.toString()
      );

      return invItem.id;
    };

    item1Id = await createTestItem(1);
    item2Id = await createTestItem(2);

    // Create POS Terminal
    const terminal = await posTerminalService.createTerminal({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      storeId,
      defaultWarehouseId: warehouseId.toString(),
      code: `TERM-${suffix}`,
      name: `Main Register ${suffix}`,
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

    // Create an OPEN POS Session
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

    // Create VIP Customer Group (10% discount) & Customer
    const vipGroup = await customerService.createCustomerGroup({
      companyId: companyId.toString(),
      code: `VIP-${suffix}`,
      name: `VIP Tier ${suffix}`,
      discountPercent: '10.00',
    });

    const customer = await customerService.createCustomer({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      customerGroupId: vipGroup.id,
      code: `CUST-POS-${suffix}`,
      name: `Test VIP Customer ${suffix}`,
      creditLimit: '5000.0000',
      paymentTermsDays: 15,
    });
    vipCustomerId = customer.id;
  });

  it('1. Executes atomic POS checkout with split tender (CASH + CARD), deducts warehouse stock, writes ledger, and returns receipt payload', async () => {
    const idempotencyKey = `POS-CHK-1-${suffix}`;

    const result = await posSalesService.executeCheckout(
      {
        posTerminalId: terminalId,
        posSessionId: sessionId,
        customerId: vipCustomerId,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey,
        items: [
          {
            inventoryItemId: item1Id.toString(),
            quantity: '2.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '10.00', // 100 + 10 tax = 110
          },
          {
            inventoryItemId: item2Id.toString(),
            quantity: '3.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '30.0000',
            discountAmount: '10.0000', // 90 - 10 = 80
            taxRatePercent: '0.00',
          },
        ],
        payments: [
          { paymentMethod: 'CASH', amount: '100.0000' },
          { paymentMethod: 'CARD', amount: '90.0000', paymentReference: 'AUTH-9911' },
        ],
      },
      cashierEmployeeId.toString()
    );

    expect(result.success).toBe(true);
    expect(result.isIdempotentReplay).toBe(false);
    expect(result.status).toBe('POSTED');
    expect(result.paymentStatus).toBe('PAID');
    expect(result.totalAmount).toBe('190.0000');
    expect(result.paidAmount).toBe('190.0000');
    expect(result.changeDue).toBe('0.0000');
    expect(result.paymentIds.length).toBe(2);
    expect(result.printPayload.receiptNumber).toBe(result.invoiceNumber);
    expect(result.printPayload.lines.length).toBe(2);

    // Verify warehouse stock balances decreased from 20 -> 18 and 20 -> 17
    const bal1 = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId, inventoryItemId: item1Id, stockStatus: 'AVAILABLE' },
    });
    const bal2 = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId, inventoryItemId: item2Id, stockStatus: 'AVAILABLE' },
    });
    expect(new Decimal(bal1.quantityOnHand.toString()).toFixed(4)).toBe('18.0000');
    expect(new Decimal(bal2.quantityOnHand.toString()).toFixed(4)).toBe('17.0000');

    // Verify immutable ledger entries exist for the inventory transaction
    const ledgerEntries = await prisma.inventoryLedgerEntry.findMany({
      where: { transactionId: BigInt(result.inventoryTransactionId) },
    });
    expect(ledgerEntries.length).toBe(2);

    // Verify POS drawer expected cash increased by $100 (from $100 -> $200)
    const updatedSession = await prisma.posSession.findUniqueOrThrow({
      where: { id: BigInt(sessionId) },
    });
    expect(new Decimal(updatedSession.expectedCash.toString()).toFixed(4)).toBe('200.0000');
  });

  it('2. Guarantees strict idempotency: duplicate checkout with same idempotencyKey returns existing invoice without double stock deduction', async () => {
    const idempotencyKey = `POS-CHK-1-${suffix}`;

    const replay = await posSalesService.executeCheckout(
      {
        posTerminalId: terminalId,
        posSessionId: sessionId,
        customerId: vipCustomerId,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey,
        items: [
          {
            inventoryItemId: item1Id.toString(),
            quantity: '2.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '10.00',
          },
          {
            inventoryItemId: item2Id.toString(),
            quantity: '3.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '30.0000',
            discountAmount: '10.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [
          { paymentMethod: 'CASH', amount: '100.0000' },
          { paymentMethod: 'CARD', amount: '90.0000' },
        ],
      },
      cashierEmployeeId.toString()
    );

    expect(replay.isIdempotentReplay).toBe(true);
    expect(replay.totalAmount).toBe('190.0000');

    // Stock remains 18 and 17 (not deducted again)
    const bal1 = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId, inventoryItemId: item1Id, stockStatus: 'AVAILABLE' },
    });
    expect(new Decimal(bal1.quantityOnHand.toString()).toFixed(4)).toBe('18.0000');
  });

  it('3. Rejects checkout and rolls back atomically when requested quantity exceeds available warehouse stock', async () => {
    await expect(
      posSalesService.executeCheckout(
        {
          posTerminalId: terminalId,
          posSessionId: sessionId,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          idempotencyKey: `POS-INSUFF-${suffix}`,
          items: [
            {
              inventoryItemId: item1Id.toString(),
              quantity: '999.0000', // Only 18 on hand
              unitOfMeasureId: pieceUomId.toString(),
              unitPrice: '50.0000',
              discountAmount: '0.0000',
              taxRatePercent: '0.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '49950.0000' }],
        },
        cashierEmployeeId.toString()
      )
    ).rejects.toThrow(/Insufficient stock/i);

    // Ensure no orphan invoice was saved
    const orphan = await prisma.salesInvoice.findUnique({
      where: { idempotencyKey: `POS-INSUFF-${suffix}` },
    });
    expect(orphan).toBeNull();
  });

  it('4. Recalculates cart prices when switching customer to VIP group and supports STORE_CREDIT settlement', async () => {
    const recalculated = await customerService.recalculateCartPricesForCustomer({
      companyId: companyId.toString(),
      customerId: vipCustomerId,
      items: [
        {
          inventoryItemId: item1Id.toString(),
          quantity: '2.0000',
          unitPrice: '50.0000',
        },
      ],
    });

    expect(recalculated[0].discountPercent).toBe('10.00');
    expect(recalculated[0].discountAmount).toBe('10.0000');
    expect(recalculated[0].netLineTotal).toBe('90.0000');

    // Seed a $50 Store Credit for vipCustomerId and use it in checkout
    const createdCredit = await prisma.customerCredit.create({
      data: {
        companyId,
        customerId: BigInt(vipCustomerId),
        sourceDocumentType: 'MANUAL_CREDIT',
        sourceDocumentId: 1n,
        originalAmount: 50.0,
        remainingAmount: 50.0,
        status: 'ACTIVE',
      },
    });

    const checkoutWithCredit = await posSalesService.executeCheckout(
      {
        posTerminalId: terminalId,
        posSessionId: sessionId,
        customerId: vipCustomerId,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `POS-CRD-CHK-${suffix}`,
        items: [
          {
            inventoryItemId: item2Id.toString(),
            quantity: '2.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '10.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [
          { paymentMethod: 'STORE_CREDIT', amount: '50.0000' },
          { paymentMethod: 'CASH', amount: '50.0000' }, // $100 tendered on $90 invoice -> $10 change due
        ],
      },
      cashierEmployeeId.toString()
    );

    expect(checkoutWithCredit.totalAmount).toBe('90.0000');
    expect(checkoutWithCredit.paidAmount).toBe('90.0000');
    expect(checkoutWithCredit.changeDue).toBe('10.0000');

    // Verify store credit is now CONSUMED
    const updatedCredit = await prisma.customerCredit.findUniqueOrThrow({
      where: { id: createdCredit.id },
    });
    expect(updatedCredit.status).toBe('CONSUMED');
    expect(new Decimal(updatedCredit.remainingAmount.toString()).toFixed(4)).toBe('0.0000');
  });
});
