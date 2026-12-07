/**
 * Unit & Integration Tests: POS Cash Drawer Sessions & Daily Reconciliation
 * Feature: 010-transactions-management (US3: T029)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service';
import { posSessionService } from '@/modules/pos/services/pos-session.service';
import { posSalesService } from '@/modules/pos/services/pos-sales.service';
import { ReconcilePOSSessionInputSchema } from '@/modules/pos/schemas/pos.schema';
import { evaluateOpeningFloatOverride } from '@/modules/pos/utils/pos-opening-float';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';

describe('US3: POS Cash Drawer Sessions & Daily Reconciliation', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = Date.now().toString().slice(-6);

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let storeId: string;
  let cashierId: bigint;
  let managerId: bigint;
  let pieceUomId: bigint;
  let itemId: bigint;
  let terminalId: string;
  let sessionId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({
      where: { isActive: true, code: { notIn: ['STORE-TEST-CO', 'TEST-BRANCH-MGT-CO', 'TEST-ORG-CO'] } },
      orderBy: { id: 'asc' },
    });
    companyId = company.id;

    const branchType = await prisma.branchType.findFirstOrThrow();
    const warehouseType = await prisma.warehouseType.findFirstOrThrow();
    const warehouseStatus =
      (await prisma.warehouseStatus.findFirst({ where: { code: 'ACTIVE' } })) ??
      (await prisma.warehouseStatus.findFirstOrThrow({ where: { code: { not: 'DELETED' } } }));

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-SES-${suffix}`,
        name: `POS Sessions Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    });
    branchId = branch.id;

    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `STR-SES-${suffix}`,
        name: `POS Sessions Store ${suffix}`,
        currencyId: company.defaultCurrencyId || 1,
        phone: '+201000000002',
        email: `ses-${suffix}@store.local`,
      },
    });
    storeId = store.id;

    const warehouse = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH-SES-${suffix}`,
        name: `POS Sessions WH ${suffix}`,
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

    const employees = await prisma.employee.findMany({
      where: {
        status: 'ACTIVE',
        primaryBranch: { companyId },
      },
      orderBy: { id: 'asc' },
      take: 2,
    });

    if (employees.length >= 1) {
      cashierId = employees[0].id;
    } else {
      const cashier = await prisma.employee.create({
        data: {
          employeeNumber: `CSH-SES-${suffix}`,
          firstName: 'Store',
          lastName: 'Cashier',
          email: `csh-${suffix}@store.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      cashierId = cashier.id;
    }

    if (employees.length >= 2) {
      managerId = employees[1].id;
    } else {
      const mgr = await prisma.employee.create({
        data: {
          employeeNumber: `MGR-SES-${suffix}`,
          firstName: 'Store',
          lastName: 'Manager',
          email: `mgr-${suffix}@store.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      });
      managerId = mgr.id;
    }

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    pieceUomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-SES-${suffix}`,
        name: `Session Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUomId,
        primarySku: `SKU-SES-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-SES-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-SES-${suffix}`,
        baseUomId: pieceUomId,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-SES-${suffix}`,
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
        referenceId: `SEED-SES-${suffix}`,
        idempotencyKey: `SEED-SES-KEY-${suffix}`,
        lines: [
          {
            inventoryItemId: itemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '20.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '10.0000',
          },
        ],
      },
      cashierId.toString()
    );

    const terminal = await posTerminalService.createTerminal({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      storeId,
      defaultWarehouseId: warehouseId.toString(),
      code: `TRM-SES-${suffix}`,
      name: `Session Register ${suffix}`,
      isActive: true,
    });
    terminalId = terminal.id;
  });

  it('1. Opens a POS session with $100 opening float and blocks opening a second concurrent session on the same terminal', async () => {
    const opened = await posSessionService.openSession(
      {
        posTerminalId: terminalId,
        cashierEmployeeId: cashierId.toString(),
        openingFloat: '100.0000',
        notes: 'Morning Shift Float',
      },
      cashierId.toString()
    );

    expect(opened.status).toBe('OPEN');
    expect(opened.openingFloat).toBe('100.0000');
    expect(opened.expectedCash).toBe('100.0000');
    sessionId = opened.id;

    // Attempting to open another session on the same terminal must fail
    await expect(
      posSessionService.openSession({
        posTerminalId: terminalId,
        openingFloat: '50.0000',
      })
    ).rejects.toThrow(/already has an active OPEN session/i);
  });

  it('2. Tracks $50 cash sale and $20 cash-out expense to compute $130 expected cash', async () => {
    // 1. Execute $50 cash sale
    await posSalesService.executeCheckout(
      {
        posTerminalId: terminalId,
        posSessionId: sessionId,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `SES-SALE-${suffix}`,
        items: [
          {
            inventoryItemId: itemId.toString(),
            quantity: '1.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
            discountAmount: '0.0000',
            taxRatePercent: '0.00',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '50.0000' }],
      },
      cashierId.toString()
    );

    // 2. Record $20 CASH_OUT (paid-out expense)
    const cashOutRes = await posSessionService.recordCashMovement(
      {
        posSessionId: sessionId,
        movementType: 'CASH_OUT',
        amount: '20.0000',
        reason: 'Courier delivery fee paid out',
      },
      cashierId.toString()
    );

    // Expected cash = 100 (float) + 50 (sale) - 20 (cash out) = 130.0000
    expect(cashOutRes.session.expectedCash).toBe('130.0000');
  });

  it('3. Closes session with $125 counted denominations, computes -$5.0000 shortage variance, and enforces Store Manager SoD sign-off', async () => {
    const closed = await posSessionService.closeSession(
      {
        posSessionId: sessionId,
        actualCash: '125.0000',
        cashDenominations: {
          '50': 2,
          '20': 1,
          '5': 1,
        },
        closingNotes: 'End of shift count',
      },
      cashierId.toString()
    );

    expect(closed.status).toBe('CLOSED');
    expect(closed.expectedCash).toBe('130.0000');
    expect(closed.actualCash).toBe('125.0000');
    expect(closed.cashVariance).toBe('-5.0000');
    expect(closed.requiresManagerSignOff).toBe(true);

    // Cashier cannot sign off their own variance (Separation of Duties)
    await expect(
      posSessionService.reconcileSession({
        posSessionId: sessionId,
        managerEmployeeId: cashierId.toString(),
        notes: 'Self sign-off attempt',
      })
    ).rejects.toThrow(/Separation of Duties violation/i);

    // Store Manager signs off and reconciles session
    const reconciled = await posSessionService.reconcileSession({
      posSessionId: sessionId,
      managerEmployeeId: managerId.toString(),
      notes: 'Verified shortage of $5',
    });

    expect(reconciled.status).toBe('RECONCILED');
    expect(reconciled.reconciledByEmployeeId).toBe(managerId.toString());
  });

  it('4. Rejects reconciliation with a clean domain error when managerEmployeeId does not exist', async () => {
    const opened = await posSessionService.openSession(
      {
        posTerminalId: terminalId,
        cashierEmployeeId: cashierId.toString(),
        openingFloat: '50.0000',
        notes: 'Adjusted float for reconciliation error test',
      },
      cashierId.toString()
    );
    await posSessionService.closeSession(
      {
        posSessionId: opened.id,
        actualCash: '50.0000',
      },
      cashierId.toString()
    );

    await expect(
      posSessionService.reconcileSession({
        posSessionId: opened.id,
        managerEmployeeId: '999999999',
        notes: 'Non-existent manager test',
      })
    ).rejects.toThrow(/does not exist/i);
  });

  it('5. Rejects reconciliation when the reconciling employee is not ACTIVE', async () => {
    const inactiveMgr = await prisma.employee.create({
      data: {
        employeeNumber: `INACT-MGR-${suffix}`,
        firstName: 'Inactive',
        lastName: 'Manager',
        email: `inact-mgr-${suffix}@store.local`,
        primaryBranchId: branchId,
        status: 'INACTIVE',
      },
    });

    const closed = await prisma.posSession.findFirstOrThrow({
      where: { terminalId, status: 'CLOSED' },
      orderBy: { id: 'desc' },
    });

    await expect(
      posSessionService.reconcileSession({
        posSessionId: closed.id.toString(),
        managerEmployeeId: inactiveMgr.id.toString(),
      })
    ).rejects.toThrow(/not ACTIVE/i);
  });

  it('6. Allows reconciling a FORCE_CLOSED session by an active manager in the same company', async () => {
    const forceClosedSession = await prisma.posSession.create({
      data: {
        companyId,
        terminalId,
        cashierEmployeeId: cashierId,
        status: 'FORCE_CLOSED',
        openingFloat: '100.0000',
        expectedCash: '100.0000',
        actualCash: '100.0000',
        cashVariance: '0.0000',
        closedAt: new Date(),
        forceClosedByEmployeeId: managerId,
        forceCloseReason: 'Terminal crash test',
      },
    });

    const reconciled = await posSessionService.reconcileSession({
      companyId: companyId.toString(),
      posSessionId: forceClosedSession.id.toString(),
      managerEmployeeId: managerId.toString(),
      notes: 'Force-closed session verified',
    });

    expect(reconciled.status).toBe('RECONCILED');
    expect(reconciled.reconciledByEmployeeId).toBe(managerId.toString());
  });

  it('7. Validates ReconcilePOSSessionInputSchema without managerEmployeeId and rejects non-numeric IDs', () => {
    const parsed = ReconcilePOSSessionInputSchema.parse({
      posSessionId: '123',
      notes: 'OK',
    });
    expect(parsed).toEqual({ posSessionId: '123', notes: 'OK' });
    expect('managerEmployeeId' in parsed).toBe(false);

    expect(() =>
      ReconcilePOSSessionInputSchema.parse({
        posSessionId: 'abc',
        notes: 'Invalid ID',
      })
    ).toThrow();
  });

  it('8. Carries over previous closed amount, falls back to expectedCash on FORCE_CLOSED null actualCash, and enforces override reason & audit logging', async () => {
    const carryoverTerminal = await posTerminalService.createTerminal({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      storeId,
      defaultWarehouseId: warehouseId.toString(),
      code: `TRM-CRY-${suffix}`,
      name: `Carryover Terminal ${suffix}`,
      isActive: true,
    });

    // 1. No previous closed session -> null
    const initialPrev = await posSessionService.getLastClosedSessionForTerminal({
      companyId: companyId.toString(),
      terminalId: carryoverTerminal.id,
    });
    expect(initialPrev).toBeNull();

    // 2. Opening first session succeeds without notes; while OPEN, previous closed is still null
    const firstSession = await posSessionService.openSession(
      {
        posTerminalId: carryoverTerminal.id,
        cashierEmployeeId: cashierId.toString(),
        openingFloat: '175.50',
      },
      cashierId.toString()
    );
    expect(firstSession.openingFloat).toBe('175.5000');

    const whileOpenPrev = await posSessionService.getLastClosedSessionForTerminal({
      companyId: companyId.toString(),
      terminalId: carryoverTerminal.id,
    });
    expect(whileOpenPrev).toBeNull();

    // 3. Close first session with actualCash = 175.5000
    await posSessionService.closeSession(
      {
        posSessionId: firstSession.id,
        actualCash: '175.5000',
      },
      cashierId.toString()
    );

    const afterFirstClose = await posSessionService.getLastClosedSessionForTerminal({
      companyId: companyId.toString(),
      terminalId: carryoverTerminal.id,
    });
    expect(afterFirstClose).not.toBeNull();
    expect(afterFirstClose?.previousSessionId).toBe(firstSession.id);
    expect(afterFirstClose?.carriedOverAmount).toBe('175.5000');
    expect(afterFirstClose?.usedExpectedFallback).toBe(false);

    // 4. Opening next session with matching float succeeds WITHOUT notes and logs non-overridden audit metadata
    const secondSession = await posSessionService.openSession(
      {
        posTerminalId: carryoverTerminal.id,
        cashierEmployeeId: cashierId.toString(),
        openingFloat: '175.50',
      },
      cashierId.toString()
    );
    expect(secondSession.openingFloat).toBe('175.5000');

    const secondAudit = await prisma.securityAuditLog.findFirstOrThrow({
      where: {
        eventType: 'POS_SESSION_OPENED',
        targetEntityType: 'PosSession',
        targetEntityId: secondSession.id,
      },
      orderBy: { id: 'desc' },
    });
    expect(secondAudit.newValues).toMatchObject({
      previousSessionId: firstSession.id,
      previousClosedAmount: '175.5000',
      previousClosedSource: 'actualCash',
      openingFloatOverridden: false,
      openingFloatVariance: '0.0000',
    });

    // Close second session normally, then create a FORCE_CLOSED session with actualCash = null & expectedCash = 210.0000
    await posSessionService.closeSession(
      {
        posSessionId: secondSession.id,
        actualCash: '175.5000',
      },
      cashierId.toString()
    );

    const forceClosed = await prisma.posSession.create({
      data: {
        companyId,
        terminalId: carryoverTerminal.id,
        cashierEmployeeId: cashierId,
        status: 'FORCE_CLOSED',
        openingFloat: '200.0000',
        expectedCash: '210.0000',
        actualCash: null,
        cashVariance: null,
        closedAt: new Date(Date.now() + 5000),
        forceClosedByEmployeeId: managerId,
        forceCloseReason: 'Power outage test',
      },
    });

    const afterForceClose = await posSessionService.getLastClosedSessionForTerminal({
      companyId: companyId.toString(),
      terminalId: carryoverTerminal.id,
    });
    expect(afterForceClose?.previousSessionId).toBe(forceClosed.id.toString());
    expect(afterForceClose?.status).toBe('FORCE_CLOSED');
    expect(afterForceClose?.carriedOverAmount).toBe('210.0000');
    expect(afterForceClose?.usedExpectedFallback).toBe(true);

    // 5. Overriding float without notes or with short notes must reject
    await expect(
      posSessionService.openSession(
        {
          posTerminalId: carryoverTerminal.id,
          cashierEmployeeId: cashierId.toString(),
          openingFloat: '190.0000',
        },
        cashierId.toString()
      )
    ).rejects.toThrow(/differs from previous closed amount.*reason/i);

    await expect(
      posSessionService.openSession(
        {
          posTerminalId: carryoverTerminal.id,
          cashierEmployeeId: cashierId.toString(),
          openingFloat: '190.0000',
          notes: 'ab',
        },
        cashierId.toString()
      )
    ).rejects.toThrow(/differs from previous closed amount.*reason/i);

    // 6. Explicitly passing confirmFloatOverride: false must reject even with notes
    await expect(
      posSessionService.openSession(
        {
          posTerminalId: carryoverTerminal.id,
          cashierEmployeeId: cashierId.toString(),
          openingFloat: '190.0000',
          notes: 'Removed $20 for safe drop',
          confirmFloatOverride: false,
        },
        cashierId.toString()
      )
    ).rejects.toThrow(/explicitly confirmed/i);

    // 7. Overriding with valid reason and confirmFloatOverride: true succeeds & persists audit + movement
    const thirdSession = await posSessionService.openSession(
      {
        posTerminalId: carryoverTerminal.id,
        cashierEmployeeId: cashierId.toString(),
        openingFloat: '190.0000',
        notes: 'Removed $20 for petty cash safe drop',
        confirmFloatOverride: true,
      },
      cashierId.toString()
    );
    expect(thirdSession.openingFloat).toBe('190.0000');

    const openingMovement = await prisma.posSessionCashMovement.findFirstOrThrow({
      where: {
        posSessionId: BigInt(thirdSession.id),
        movementType: 'OPENING_FLOAT',
      },
    });
    expect(openingMovement.reason).toContain(
      'override from previous closed 210.00'
    );
    expect(openingMovement.reason).toContain(
      'Removed $20 for petty cash safe drop'
    );

    const thirdAudit = await prisma.securityAuditLog.findFirstOrThrow({
      where: {
        eventType: 'POS_SESSION_OPENED',
        targetEntityType: 'PosSession',
        targetEntityId: thirdSession.id,
      },
      orderBy: { id: 'desc' },
    });
    expect(thirdAudit.newValues).toMatchObject({
      previousSessionId: forceClosed.id.toString(),
      previousClosedAmount: '210.0000',
      previousClosedSource: 'expectedCash',
      openingFloatOverridden: true,
      openingFloatVariance: '-20.0000',
      overrideReason: 'Removed $20 for petty cash safe drop',
    });
  });
});

describe('evaluateOpeningFloatOverride', () => {
  const samplePrevious = {
    previousSessionId: '42',
    status: 'CLOSED' as const,
    closedAt: '2026-12-07T18:00:00.000Z',
    actualCash: '125.0000',
    expectedCash: '125.0000',
    carriedOverAmount: '125.0000',
    usedExpectedFallback: false,
    cashierName: 'Sara Ali',
  };

  it('allows 0.00 without notes or confirmation when no previous closed session exists', () => {
    const res = evaluateOpeningFloatOverride({
      openingFloatInput: '0.00',
      previousClosed: null,
      notes: '',
      overrideAcknowledged: false,
    });
    expect(res.hasPreviousSession).toBe(false);
    expect(res.isValidFloat).toBe(true);
    expect(res.isOverridden).toBe(false);
    expect(res.carriedOverDisplay).toBe('0.00');
    expect(res.canSubmit).toBe(true);
  });

  it('treats equivalent numeric formats as matching with no override', () => {
    for (const val of ['125', '125.0', '125.00', '125.0000']) {
      const res = evaluateOpeningFloatOverride({
        openingFloatInput: val,
        previousClosed: samplePrevious,
        notes: '',
        overrideAcknowledged: false,
      });
      expect(res.isOverridden).toBe(false);
      expect(res.varianceDirection).toBe('none');
      expect(res.canSubmit).toBe(true);
    }
  });

  it('detects surplus and shortage overrides and requires both reason and confirmation', () => {
    const missingBoth = evaluateOpeningFloatOverride({
      openingFloatInput: '145.50',
      previousClosed: samplePrevious,
      notes: '  ',
      overrideAcknowledged: false,
    });
    expect(missingBoth.isOverridden).toBe(true);
    expect(missingBoth.varianceDirection).toBe('over');
    expect(missingBoth.varianceFormatted).toBe('+20.50');
    expect(missingBoth.absVarianceFormatted).toBe('20.50');
    expect(missingBoth.isReasonValid).toBe(false);
    expect(missingBoth.canSubmit).toBe(false);

    const missingCheckbox = evaluateOpeningFloatOverride({
      openingFloatInput: '100.00',
      previousClosed: samplePrevious,
      notes: 'Bank drop before opening',
      overrideAcknowledged: false,
    });
    expect(missingCheckbox.isOverridden).toBe(true);
    expect(missingCheckbox.varianceDirection).toBe('under');
    expect(missingCheckbox.varianceFormatted).toBe('-25.00');
    expect(missingCheckbox.absVarianceFormatted).toBe('25.00');
    expect(missingCheckbox.isReasonValid).toBe(true);
    expect(missingCheckbox.canSubmit).toBe(false);

    const confirmed = evaluateOpeningFloatOverride({
      openingFloatInput: '100.00',
      previousClosed: samplePrevious,
      notes: 'Bank drop before opening',
      overrideAcknowledged: true,
    });
    expect(confirmed.canSubmit).toBe(true);
  });

  it('rejects empty or negative float inputs', () => {
    for (const invalid of ['', '   ', '-10', 'abc']) {
      const res = evaluateOpeningFloatOverride({
        openingFloatInput: invalid,
        previousClosed: samplePrevious,
        notes: 'Valid reason',
        overrideAcknowledged: true,
      });
      expect(res.isValidFloat).toBe(false);
      expect(res.canSubmit).toBe(false);
    }
  });
});

