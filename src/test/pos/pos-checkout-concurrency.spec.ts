/**
 * Integration & Concurrency Tests: Operational POS Checkout, Server Pricing,
 * Safety Stock + Last-Unit Race, Alternative Warehouse, Suspended Carts & Gift Cards
 * Feature: 014-pos-management-module (US4: T035)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { posSalesService } from '@/modules/pos/services/pos-sales.service';
import { posRegisterService } from '@/modules/pos/services/pos-register.service';
import { posSessionService } from '@/modules/pos/services/pos-session.service';
import { defaultReferenceGiftCardAdapter } from '@/modules/pos/adapters/pos-gift-card.adapter';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('T035: Operational POS Checkout, Server Pricing, Concurrency & Gift Cards', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = `T35-${Date.now().toString().slice(-6)}`;

  let companyId: bigint;
  let branchId: bigint;
  let storeId: string;
  let wh1Id: bigint;
  let wh2Id: bigint;
  let currencyId: number;
  let uomId: bigint;
  let categoryId: bigint;

  let cashierId: bigint;
  let supervisorId: bigint;

  let itemPricedId: bigint;
  let itemRaceId: bigint;
  let itemAltWhId: bigint;

  let priceListId: bigint;
  let terminalId: string;
  let registerId: string;
  let registerSessionId: string;
  let operatingSessionId: string;
  let shiftId: string;

  const createdTerminalIds: string[] = [];
  const createdRegisterIds: string[] = [];
  const createdEmployeeIds: bigint[] = [];

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({
      where: { isActive: true, code: { notIn: ['STORE-TEST-CO', 'TEST-BRANCH-MGT-CO', 'TEST-ORG-CO'] } },
      orderBy: { id: 'asc' },
    });
    companyId = company.id;

    const branchType = await prisma.branchType.findFirstOrThrow();
    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-${suffix}`,
        name: `T35 Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    });
    branchId = branch.id;

    const currency =
      (await prisma.currency.findFirst({ where: { id: company.defaultCurrencyId || 1 } })) ??
      (await prisma.currency.findFirstOrThrow({ where: { isActive: true } }));
    currencyId = currency.id;

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    categoryId = cat.id;

    // Create dedicated isolated store & two warehouses
    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `STR-${suffix}`,
        name: `T35 Store ${suffix}`,
        currencyId,
        allowPosSales: true,
        allowReturns: true,
      },
    });
    storeId = store.id;

    const warehouseType = await prisma.warehouseType.findFirstOrThrow();
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow();

    const wh1 = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH1-${suffix}`,
        name: `Primary T35 WH ${suffix}`,
      },
    });
    const wh2 = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH2-${suffix}`,
        name: `Alt T35 WH ${suffix}`,
      },
    });
    wh1Id = wh1.id;
    wh2Id = wh2.id;

    await prisma.storeWarehouse.createMany({
      data: [
        {
          storeId,
          warehouseId: wh1Id,
          isDefaultSalesSource: true,
          approvalStatus: 'APPROVED',
          priority: 1,
          isActive: true,
        },
        {
          storeId,
          warehouseId: wh2Id,
          isDefaultSalesSource: false,
          approvalStatus: 'APPROVED',
          priority: 2,
          isActive: true,
        },
      ],
    });

    // Create Cashier & Supervisor (Supervisor has pos_manager role / pos.price.override)
    const cashier = await prisma.employee.create({
      data: {
        employeeNumber: `CSH-${suffix}`,
        firstName: 'Cashier',
        lastName: suffix,
        email: `csh-${suffix}@pos.local`,
        primaryBranchId: branchId,
        status: 'ACTIVE',
      },
    });
    const supervisor = await prisma.employee.create({
      data: {
        employeeNumber: `SUP-${suffix}`,
        firstName: 'Supervisor',
        lastName: suffix,
        email: `sup-${suffix}@pos.local`,
        primaryBranchId: branchId,
        status: 'ACTIVE',
      },
    });
    cashierId = cashier.id;
    supervisorId = supervisor.id;
    createdEmployeeIds.push(cashierId, supervisorId);

    const mgrRole = await prisma.role.findFirst({ where: { key: 'pos_manager' } });
    const cshRole = await prisma.role.findFirst({ where: { key: 'cashier' } });
    if (mgrRole) {
      await prisma.employeeRoleAssignment.create({
        data: { employeeId: supervisorId, roleId: mgrRole.id, scopeType: 'COMPANY', status: 'ACTIVE' },
      });
    }
    if (cshRole) {
      await prisma.employeeRoleAssignment.create({
        data: { employeeId: cashierId, roleId: cshRole.id, scopeType: 'COMPANY', status: 'ACTIVE' },
      });
    }

    // Create terminal paired to both warehouses with ALTERNATIVE_WAREHOUSE? Start with BLOCK, toggle for WH test
    const terminal = await prisma.posTerminal.create({
      data: {
        companyId,
        branchId,
        storeId,
        assignedWarehouseId: wh1Id,
        terminalCode: `TRM-${suffix}`,
        name: `T35 Terminal ${suffix}`,
        status: 'ACTIVE',
        terminalType: 'COUNTER',
        warehouseSelectionPolicy: 'ALLOW_ALLOWED_LIST',
        inventoryAvailabilityPolicy: 'BLOCK',
        isActive: true,
      },
    });
    terminalId = terminal.id;
    createdTerminalIds.push(terminalId);

    await prisma.posTerminalWarehouse.createMany({
      data: [
        {
          companyId,
          posTerminalId: terminalId,
          warehouseId: wh1Id,
          isDefault: true,
          canSell: true,
          canReturn: true,
          priority: 1,
          isActive: true,
        },
        {
          companyId,
          posTerminalId: terminalId,
          warehouseId: wh2Id,
          isDefault: false,
          canSell: true,
          canReturn: true,
          priority: 2,
          isActive: true,
        },
      ],
    });

    const register = await posRegisterService.createCashRegister({
      companyId,
      actorEmployeeId: supervisorId,
      data: {
        branchId: branchId.toString(),
        storeId,
        registerCode: `REG-${suffix}`,
        name: `Drawer ${suffix}`,
        currencyId,
      },
    });
    registerId = register.id;
    createdRegisterIds.push(registerId);

    await posRegisterService.pairTerminalRegister({
      companyId,
      actorEmployeeId: supervisorId,
      data: {
        posTerminalId: terminalId,
        cashRegisterId: registerId,
        isDefault: true,
      },
    });

    const regSes = await posRegisterService.openRegisterSession({
      companyId,
      actorEmployeeId: cashierId,
      data: {
        cashRegisterId: registerId,
        posTerminalId: terminalId,
        openingBalance: '100.0000',
      },
    });
    registerSessionId = regSes.id;

    const opSes = await posSessionService.openOperatingSession({
      companyId,
      actorEmployeeId: cashierId,
      data: {
        terminalId,
        registerSessionId,
        openingFloat: '100.0000',
      },
    });
    operatingSessionId = opSes.session.id;
    shiftId = opSes.shift.id;

    const createStockItem = async (
      tag: string,
      wh1Qty: string,
      wh2Qty?: string
    ) => {
      const prod = await prisma.product.create({
        data: {
          companyId,
          productCode: `PRD-${tag}-${suffix}`,
          name: `Product ${tag} ${suffix}`,
          categoryId,
          productType: 'STOCKABLE',
          status: 'ACTIVE',
          baseUomId: uomId,
          primarySku: `SKU-${tag}-${suffix}`,
        },
      });
      const variant = await prisma.productVariant.create({
        data: {
          productId: prod.id,
          companyId,
          variantCode: `VAR-${tag}-${suffix}`,
          variantName: 'Default',
          sku: `VSKU-${tag}-${suffix}`,
          baseUomId: uomId,
          isActive: true,
        },
      });
      const inv = await prisma.inventoryItem.create({
        data: {
          companyId,
          productVariantId: variant.id,
          inventoryCode: `INV-${tag}-${suffix}`,
          stockUomId: uomId,
          status: 'ACTIVE',
        },
      });

      if (Number(wh1Qty) > 0) {
        await stockEngine.postTransaction(
          {
            companyId: companyId.toString(),
            warehouseId: wh1Id.toString(),
            transactionType: 'OPENING_BALANCE',
            referenceType: 'SEED',
            referenceId: `SEED1-${tag}-${suffix}`,
            idempotencyKey: `SEED1-${tag}-${suffix}`,
            lines: [
              {
                inventoryItemId: inv.id.toString(),
                warehouseId: wh1Id.toString(),
                quantity: wh1Qty,
                direction: 'IN',
                stockStatus: 'AVAILABLE',
                unitCost: '15.0000',
              },
            ],
          },
          cashierId.toString()
        );
      }

      if (wh2Qty && Number(wh2Qty) > 0) {
        await stockEngine.postTransaction(
          {
            companyId: companyId.toString(),
            warehouseId: wh2Id.toString(),
            transactionType: 'OPENING_BALANCE',
            referenceType: 'SEED',
            referenceId: `SEED2-${tag}-${suffix}`,
            idempotencyKey: `SEED2-${tag}-${suffix}`,
            lines: [
              {
                inventoryItemId: inv.id.toString(),
                warehouseId: wh2Id.toString(),
                quantity: wh2Qty,
                direction: 'IN',
                stockStatus: 'AVAILABLE',
                unitCost: '15.0000',
              },
            ],
          },
          cashierId.toString()
        );
      }

      return { invId: inv.id, prodId: prod.id, variantId: variant.id };
    };

    const priced = await createStockItem('PRC', '30.0000');
    const race = await createStockItem('RACE', '5.0000');
    const alt = await createStockItem('ALT', '0.0000', '10.0000');
    itemPricedId = priced.invId;
    itemRaceId = race.invId;
    itemAltWhId = alt.invId;

    // Seed Reserved = 1.0000 and SafetyStock = 2.0000 on itemRaceId -> Sellable Available = 5 - 1 - 2 = 2
    await prisma.stockBalance.updateMany({
      where: { companyId, warehouseId: wh1Id, inventoryItemId: itemRaceId },
      data: { quantityReserved: new Decimal('1.0000').toFixed(4) },
    });
    await prisma.inventoryReorderPolicy.create({
      data: {
        companyId,
        inventoryItemId: itemRaceId,
        warehouseId: wh1Id,
        safetyStock: '2.0000',
        isActive: true,
      },
    });

    // Seed authoritative PriceList ($100.0000 for itemPricedId) assigned directly to terminalId
    const pl = await prisma.priceList.create({
      data: {
        companyId,
        code: `PL-${suffix}`,
        name: `T35 Terminal PriceList ${suffix}`,
        type: 'RETAIL',
        status: 'ACTIVE',
        allowManualOverride: true,
      },
    });
    priceListId = pl.id;

    const plVer = await prisma.priceListVersion.create({
      data: {
        priceListId,
        versionNumber: 1,
        currencyId,
        status: 'DRAFT',
        effectiveFrom: new Date(Date.now() - 3600_000),
      },
    });

    await prisma.priceListItem.create({
      data: {
        priceListVersionId: plVer.id,
        productId: priced.prodId,
        productVariantId: priced.variantId,
        unitOfMeasureId: uomId,
        unitPrice: '100.0000',
        isActive: true,
      },
    });

    await prisma.priceListVersion.update({
      where: { id: plVer.id },
      data: {
        status: 'PUBLISHED',
        publishedAt: new Date(),
        publishedByEmployeeId: supervisorId,
      },
    });

    await prisma.priceListAssignment.create({
      data: {
        companyId,
        priceListId,
        scopeType: 'POS_TERMINAL',
        targetId: terminalId,
        specificityRank: 500,
        priority: 1,
        isActive: true,
      },
    });

    // Seed gift card for split payment test
    defaultReferenceGiftCardAdapter.seedCard(companyId.toString(), `GC-${suffix}`, '50.0000');
  });

  afterAll(async () => {
    defaultReferenceGiftCardAdapter.reset();
  });

  it('1. Rejects client-tampered prices unless authorized override + supervisor SoD is supplied', async () => {
    await expect(
      posSalesService.executeCheckout(
        {
          posTerminalId: terminalId,
          posSessionId: operatingSessionId,
          registerSessionId,
          employeeShiftId: shiftId,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          applyPromotions: false,
          idempotencyKey: `T35-TAMPER-${suffix}`,
          items: [
            {
              inventoryItemId: itemPricedId.toString(),
              quantity: '1.0000',
              unitOfMeasureId: uomId.toString(),
              unitPrice: '10.0000', // Tampered below authoritative $100
              discountAmount: '0.0000',
              taxRatePercent: '0.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '10.0000' }],
        },
        cashierId.toString()
      )
    ).rejects.toThrow(/Authoritative price mismatch/i);

    // Authorized override with verified supervisor PosActionApproval succeeds & records originalUnitPrice = 100.0000
    const approvalRecord = await prisma.posActionApproval.create({
      data: {
        companyId,
        branchId,
        storeId,
        posTerminalId: terminalId,
        posSessionId: BigInt(operatingSessionId),
        registerSessionId: BigInt(registerSessionId),
        operationType: 'PRICE_OVERRIDE',
        referenceEntityType: 'POS_OVERRIDE',
        referenceEntityId: terminalId,
        requestedByEmployeeId: cashierId,
        approverEmployeeId: supervisorId,
        inventoryItemId: itemPricedId,
        status: 'APPROVED',
        reason: 'Display damage courtesy price',
        decidedAt: new Date(),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    const overrideRes = await posSalesService.executeCheckout(
      {
        posTerminalId: terminalId,
        posSessionId: operatingSessionId,
        registerSessionId,
        employeeShiftId: shiftId,
        approvedByEmployeeId: supervisorId.toString(),
        approvalId: approvalRecord.id,
        overrideReason: 'Display damage courtesy price',
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        applyPromotions: false,
        idempotencyKey: `T35-OVR-${suffix}`,
        items: [
          {
            inventoryItemId: itemPricedId.toString(),
            quantity: '1.0000',
            unitOfMeasureId: uomId.toString(),
            unitPrice: '80.0000',
            isManualPriceOverride: true,
            manualPriceReason: 'Display model discount',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '80.0000' }],
      },
      cashierId.toString()
    );

    expect(overrideRes.success).toBe(true);
    expect(overrideRes.totalAmount).toBe('80.0000');

    const line = await prisma.salesInvoiceLine.findFirstOrThrow({
      where: { salesInvoiceId: BigInt(overrideRes.invoiceId) },
    });
    expect(new Decimal(line.originalUnitPrice?.toString() ?? '0').toFixed(4)).toBe('100.0000');
  });

  it('2. Enforces Available = OnHand - Reserved - SafetyStock and serializes last-unit race atomically', async () => {
    // 5 OnHand - 1 Reserved - 2 Safety = 2 Available. Trying 3 must fail.
    await expect(
      posSalesService.executeCheckout(
        {
          posTerminalId: terminalId,
          posSessionId: operatingSessionId,
          registerSessionId,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          applyPromotions: false,
          idempotencyKey: `T35-OVER-SAFE-${suffix}`,
          items: [
            {
              inventoryItemId: itemRaceId.toString(),
              quantity: '3.0000',
              unitOfMeasureId: uomId.toString(),
              unitPrice: '20.0000',
              discountAmount: '0.0000',
              taxRatePercent: '0.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '60.0000' }],
        },
        cashierId.toString()
      )
    ).rejects.toThrow(/Insufficient stock/i);

    // Concurrent race: two checkouts each requesting the last 2 sellable units
    const outcomes = await Promise.allSettled([
      posSalesService.executeCheckout(
        {
          posTerminalId: terminalId,
          posSessionId: operatingSessionId,
          registerSessionId,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          applyPromotions: false,
          idempotencyKey: `T35-RACE-A-${suffix}`,
          items: [
            {
              inventoryItemId: itemRaceId.toString(),
              quantity: '2.0000',
              unitOfMeasureId: uomId.toString(),
              unitPrice: '20.0000',
              discountAmount: '0.0000',
              taxRatePercent: '0.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '40.0000' }],
        },
        cashierId.toString()
      ),
      posSalesService.executeCheckout(
        {
          posTerminalId: terminalId,
          posSessionId: operatingSessionId,
          registerSessionId,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          applyPromotions: false,
          idempotencyKey: `T35-RACE-B-${suffix}`,
          items: [
            {
              inventoryItemId: itemRaceId.toString(),
              quantity: '2.0000',
              unitOfMeasureId: uomId.toString(),
              unitPrice: '20.0000',
              discountAmount: '0.0000',
              taxRatePercent: '0.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '40.0000' }],
        },
        cashierId.toString()
      ),
    ]);

    const succeeded = outcomes.filter((o) => o.status === 'fulfilled');
    const failed = outcomes.filter((o) => o.status === 'rejected');
    expect(succeeded).toHaveLength(1);
    expect(failed).toHaveLength(1);

    const bal = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId: wh1Id, inventoryItemId: itemRaceId, stockStatus: 'AVAILABLE' },
    });
    expect(new Decimal(bal.quantityOnHand.toString()).toFixed(4)).toBe('3.0000');
  });

  it('3. Fulfills from alternative warehouse automatically under ALTERNATIVE_WAREHOUSE policy', async () => {
    await prisma.posTerminal.update({
      where: { id: terminalId },
      data: { inventoryAvailabilityPolicy: 'ALTERNATIVE_WAREHOUSE' },
    });

    const altResult = await posSalesService.executeCheckout(
      {
        posTerminalId: terminalId,
        posSessionId: operatingSessionId,
        registerSessionId,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        applyPromotions: false,
        idempotencyKey: `T35-ALTWH-${suffix}`,
        items: [
          {
            inventoryItemId: itemAltWhId.toString(),
            warehouseId: wh1Id.toString(), // 0 in wh1, 10 in wh2
            quantity: '2.0000',
            unitOfMeasureId: uomId.toString(),
            unitPrice: '25.0000',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [{ paymentMethod: 'CARD', amount: '50.0000', paymentReference: 'VISA-111' }],
      },
      cashierId.toString()
    );

    expect(altResult.success).toBe(true);
    expect(altResult.fulfilledWarehouses?.[0]?.warehouseId).toBe(wh2Id.toString());
    expect(altResult.fulfilledWarehouses?.[0]?.wasAlternativeWarehouse).toBe(true);

    const wh2Bal = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId: wh2Id, inventoryItemId: itemAltWhId, stockStatus: 'AVAILABLE' },
    });
    expect(new Decimal(wh2Bal.quantityOnHand.toString()).toFixed(4)).toBe('8.0000');
  });

  it('4. Suspends & resumes cart without reserving stock and settles split GIFT_CARD + CASH + CARD with register/shift & reprint tracking', async () => {
    const heldCart = await posSalesService.suspendCart(
      {
        posTerminalId: terminalId,
        posSessionId: operatingSessionId,
        cartReference: `HOLD-${suffix}`,
        couponCodes: [],
        notes: 'Customer forgot wallet',
        lines: [
          {
            inventoryItemId: itemPricedId.toString(),
            warehouseId: wh1Id.toString(),
            unitOfMeasureId: uomId.toString(),
            quantity: '1.0000',
            manualDiscountAmount: '0.0000',
          },
        ],
      },
      cashierId.toString(),
      companyId.toString()
    );
    expect(heldCart.status).toBe('SUSPENDED');

    // Confirm zero physical reservation created on stock_balances
    const balBeforeResume = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId, warehouseId: wh1Id, inventoryItemId: itemPricedId },
    });
    expect(new Decimal(balBeforeResume.quantityReserved.toString()).toFixed(4)).toBe('0.0000');

    const resumed = await posSalesService.resumeSuspendedCart(
      companyId.toString(),
      heldCart.id,
      cashierId.toString()
    );
    expect(resumed.cart.status).toBe('RESUMED');
    expect(resumed.availabilityWarnings[0]?.sufficient).toBe(true);

    // Split payment: $30 Gift Card + $40 Cash + $30 Card for authoritative $100 item
    const idempKey = `T35-SPLIT-GC-${suffix}`;
    const regBefore = await prisma.posRegisterSession.findUniqueOrThrow({
      where: { id: BigInt(registerSessionId) },
    });
    const shiftBefore = await prisma.posEmployeeShift.findUniqueOrThrow({
      where: { id: BigInt(shiftId) },
    });

    const settled = await posSalesService.executeCheckout(
      {
        posTerminalId: terminalId,
        posSessionId: operatingSessionId,
        registerSessionId,
        employeeShiftId: shiftId,
        resumedFromSuspendedCartId: heldCart.id,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        applyPromotions: false,
        idempotencyKey: idempKey,
        items: [
          {
            inventoryItemId: itemPricedId.toString(),
            quantity: '1.0000',
            unitOfMeasureId: uomId.toString(),
            unitPrice: '100.0000',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [
          { paymentMethod: 'GIFT_CARD', amount: '30.0000', paymentReference: `GC-${suffix}` },
          { paymentMethod: 'CASH', amount: '40.0000' },
          { paymentMethod: 'CARD', amount: '30.0000', paymentReference: 'MC-4422' },
        ],
      },
      cashierId.toString()
    );

    expect(settled.success).toBe(true);
    expect(settled.paymentIds).toHaveLength(3);
    expect(settled.printLogId).toBeTruthy();

    // Verify gift card remaining balance ($50 - $30 = $20)
    const gcBal = await defaultReferenceGiftCardAdapter.getBalance(
      companyId.toString(),
      `GC-${suffix}`
    );
    expect(gcBal.availableBalance).toBe('20.0000');

    // Verify register session & shift counters updated
    const regAfter = await prisma.posRegisterSession.findUniqueOrThrow({
      where: { id: BigInt(registerSessionId) },
    });
    expect(
      new Decimal(regAfter.cashSalesTotal.toString())
        .minus(new Decimal(regBefore.cashSalesTotal.toString()))
        .toFixed(4)
    ).toBe('40.0000');

    const shiftAfter = await prisma.posEmployeeShift.findUniqueOrThrow({
      where: { id: BigInt(shiftId) },
    });
    expect(shiftAfter.salesCount).toBe(shiftBefore.salesCount + 1);

    // Verify suspended cart transitioned to COMPLETED
    const completedCart = await prisma.posSuspendedCart.findUniqueOrThrow({
      where: { id: heldCart.id },
    });
    expect(completedCart.status).toBe('COMPLETED');

    // Verify idempotent replay does NOT double charge gift card
    const replay = await posSalesService.executeCheckout(
      {
        posTerminalId: terminalId,
        posSessionId: operatingSessionId,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        applyPromotions: false,
        idempotencyKey: idempKey,
        items: [
          {
            inventoryItemId: itemPricedId.toString(),
            quantity: '1.0000',
            unitOfMeasureId: uomId.toString(),
            unitPrice: '100.0000',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [{ paymentMethod: 'GIFT_CARD', amount: '100.0000', paymentReference: `GC-${suffix}` }],
      },
      cashierId.toString()
    );
    expect(replay.isIdempotentReplay).toBe(true);
    expect(replay.invoiceId).toBe(settled.invoiceId);

    const gcAfterReplay = await defaultReferenceGiftCardAdapter.getBalance(
      companyId.toString(),
      `GC-${suffix}`
    );
    expect(gcAfterReplay.availableBalance).toBe('20.0000');

    // Reprint receipt logs a second DocumentPrintLog
    const reprint = await posSalesService.reprintReceipt({
      companyId: companyId.toString(),
      invoiceId: settled.invoiceId,
      employeeId: cashierId.toString(),
      copyCount: 1,
    });
    expect(reprint.printLogId).toBeTruthy();

    const receipt = await posSalesService.getInvoiceReceipt(
      companyId.toString(),
      settled.invoiceId
    );
    expect(receipt.printLogs.length).toBeGreaterThanOrEqual(2);
  });
});
