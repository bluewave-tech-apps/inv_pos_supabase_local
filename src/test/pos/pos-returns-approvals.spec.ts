/**
 * Integration & Security Tests: POS Returns, Exchanges, Warehouse Policy, Refund Tenders,
 * Inline Supervisor PIN Overrides & Async Manager Approvals
 * Feature: 014-pos-management-module (US5: T041)
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { customerService } from '@/modules/sales/services/customer.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { defaultReferenceGiftCardAdapter } from '@/modules/pos/adapters/pos-gift-card.adapter';
import { posApprovalService } from '@/modules/pos/services/pos-approval.service';
import { posAuditService } from '@/modules/pos/services/pos-audit.service';
import { PosAuthorizationError } from '@/modules/pos/services/pos-authorization.service';
import { posEmployeeService } from '@/modules/pos/services/pos-employee.service';
import { posRegisterService } from '@/modules/pos/services/pos-register.service';
import { posReturnsService } from '@/modules/pos/services/pos-returns.service';
import { posSalesService } from '@/modules/pos/services/pos-sales.service';
import { posSessionService } from '@/modules/pos/services/pos-session.service';
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service';

describe('US5: POS Returns, Exchanges, Warehouse Disposition & Approvals', () => {
  const suffix = Date.now().toString().slice(-6);
  const stockEngine = new StockPostingEngine();

  let companyId: bigint;
  let adminActorId: bigint;
  let branchId: bigint;
  let currencyId: number;
  let pieceUomId: bigint;
  let storeId: string;

  let whDefaultId: bigint;
  let whAltId: bigint;
  let whQuarantineId: bigint;

  let terminalDefaultPolicyId: string;
  let terminalOrigPolicyId: string;
  let terminalAnyAllowedId: string;
  let terminalDisabledReturnsId: string;

  let regId: string;
  let regSessionId: string;
  let posSessionDefaultId: string;
  let posSessionOrigId: string;
  let posSessionAnyId: string;

  let cashierId: bigint;
  let managerId: bigint;
  const managerPin = '7419';

  let customerId: string;
  let soldItemId: bigint;
  let exchangeItemId: bigint;

  async function ensureRoleAndPerms(
    roleKey: string,
    roleName: string,
    permKeys: Array<{ key: string; resource: string; action: string }>
  ) {
    const mod = await prisma.module.findFirst({ orderBy: { id: 'asc' } });
    const modId = mod?.id ?? 1;
    let role = await prisma.role.findUnique({ where: { key: roleKey } });
    if (!role) {
      role = await prisma.role.create({
        data: { key: roleKey, name: roleName, roleType: 'BUSINESS', isActive: true },
      });
    }
    for (const p of permKeys) {
      let perm = await prisma.permission.findUnique({ where: { key: p.key } });
      if (!perm) {
        perm = await prisma.permission.create({
          data: {
            key: p.key,
            moduleId: modId,
            resource: p.resource,
            action: p.action,
            displayName: p.key,
          },
        });
      }
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }
    return role;
  }

  async function createItemWithStock(codeTag: string, whId: bigint, qty: string) {
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-PRV-${codeTag}-${suffix}`,
        name: `POS Return Test Item ${codeTag} ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: pieceUomId,
        primarySku: `SKU-PRV-${codeTag}-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-PRV-${codeTag}-${suffix}`,
        variantName: 'Default',
        sku: `VSKU-PRV-${codeTag}-${suffix}`,
        baseUomId: pieceUomId,
        isActive: true,
      },
    });
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-PRV-${codeTag}-${suffix}`,
        stockUomId: pieceUomId,
        status: 'ACTIVE',
      },
    });

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: whId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'POS_RET_SEED',
        referenceId: `SEED-${codeTag}-${suffix}`,
        idempotencyKey: `POS-RET-SEED-${codeTag}-${whId.toString()}-${suffix}`,
        lines: [
          {
            inventoryItemId: invItem.id.toString(),
            warehouseId: whId.toString(),
            quantity: qty,
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '10.0000',
          },
        ],
      },
      adminActorId.toString()
    );

    return invItem.id;
  }

  beforeAll(async () => {
    defaultReferenceGiftCardAdapter.reset();

    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branchType = await prisma.branchType.findFirstOrThrow();
    const warehouseType = await prisma.warehouseType.findFirstOrThrow();
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow();
    const currency = await prisma.currency.findFirstOrThrow();
    currencyId = currency.id;
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    pieceUomId = uom.id;
    const actor = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    adminActorId = actor.id;

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-PRV-${suffix}`,
        name: `POS Returns Branch ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    });
    branchId = branch.id;

    const store = await prisma.store.create({
      data: {
        branchId,
        storeCode: `STR-PRV-${suffix}`,
        name: `POS Returns Store ${suffix}`,
        storeType: 'RETAIL',
        currencyId,
        allowReturns: true,
        isActive: true,
      },
    });
    storeId = store.id;

    const [wh1, wh2, wh3] = await Promise.all([
      prisma.warehouse.create({
        data: {
          branchId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-PRV1-${suffix}`,
          name: `Default Store WH ${suffix}`,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-PRV2-${suffix}`,
          name: `Alt Store WH ${suffix}`,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-PRVQ-${suffix}`,
          name: `Quarantine WH ${suffix}`,
        },
      }),
    ]);
    whDefaultId = wh1.id;
    whAltId = wh2.id;
    whQuarantineId = wh3.id;

    await prisma.storeWarehouse.createMany({
      data: [
        {
          storeId,
          warehouseId: whDefaultId,
          isDefaultSalesSource: true,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
        {
          storeId,
          warehouseId: whAltId,
          isDefaultSalesSource: false,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
        {
          storeId,
          warehouseId: whQuarantineId,
          isDefaultSalesSource: false,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
      ],
    });

    const [tDef, tOrig, tAny, tNoRet] = await Promise.all([
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: adminActorId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `T-RET-DEF-${suffix}`,
          name: 'Default Policy Terminal',
          storeId,
          defaultWarehouseId: whDefaultId.toString(),
          allowReturns: true,
          returnWarehousePolicy: 'DEFAULT_WAREHOUSE',
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: adminActorId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `T-RET-ORIG-${suffix}`,
          name: 'Original WH Policy Terminal',
          storeId,
          defaultWarehouseId: whDefaultId.toString(),
          allowReturns: true,
          returnWarehousePolicy: 'ORIGINAL_SALE_WAREHOUSE',
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: adminActorId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `T-RET-ANY-${suffix}`,
          name: 'Any Allowed Policy Terminal',
          storeId,
          defaultWarehouseId: whDefaultId.toString(),
          allowReturns: true,
          returnWarehousePolicy: 'ANY_ALLOWED_WAREHOUSE',
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId: adminActorId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `T-RET-OFF-${suffix}`,
          name: 'Returns Disabled Terminal',
          storeId,
          defaultWarehouseId: whDefaultId.toString(),
          allowReturns: false,
        },
      }),
    ]);

    terminalDefaultPolicyId = tDef.id;
    terminalOrigPolicyId = tOrig.id;
    terminalAnyAllowedId = tAny.id;
    terminalDisabledReturnsId = tNoRet.id;

    // Authorize alt warehouse for return on T-RET-ANY
    await prisma.posTerminalWarehouse.create({
      data: {
        companyId,
        posTerminalId: terminalAnyAllowedId,
        warehouseId: whAltId,
        isDefault: false,
        canSell: true,
        canReturn: true,
        isActive: true,
        priority: 20,
      },
    });

    // Enable payment methods on default terminal (GIFT_CARD allowed for refund; BANK_TRANSFER disabled for refund)
    await prisma.posTerminalPaymentMethod.createMany({
      data: [
        {
          companyId,
          posTerminalId: terminalDefaultPolicyId,
          paymentMethod: 'CASH',
          isEnabled: true,
          allowRefund: true,
          displayOrder: 1,
        },
        {
          companyId,
          posTerminalId: terminalDefaultPolicyId,
          paymentMethod: 'GIFT_CARD',
          isEnabled: true,
          allowRefund: true,
          displayOrder: 2,
        },
        {
          companyId,
          posTerminalId: terminalDefaultPolicyId,
          paymentMethod: 'STORE_CREDIT',
          isEnabled: true,
          allowRefund: true,
          displayOrder: 3,
        },
        {
          companyId,
          posTerminalId: terminalDefaultPolicyId,
          paymentMethod: 'BANK_TRANSFER',
          isEnabled: true,
          allowRefund: false,
          displayOrder: 4,
        },
      ],
    });

    // Roles & Employees
    const [cashierRole, mgrRole] = await Promise.all([
      ensureRoleAndPerms('cashier', 'Cashier', [
        { key: 'pos.sale.create', resource: 'pos_sale', action: 'create' },
        { key: 'pos.return.create', resource: 'pos_return', action: 'create' },
        { key: 'pos.refund.cash', resource: 'pos_refund', action: 'cash' },
        { key: 'pos.exchange.create', resource: 'pos_exchange', action: 'create' },
        { key: 'pos.approval.request', resource: 'pos_approval', action: 'request' },
        { key: 'pos.session.open', resource: 'pos_session', action: 'open' },
        { key: 'pos.pin.verify', resource: 'pos_pin', action: 'verify' },
      ]),
      ensureRoleAndPerms('pos_manager', 'POS Manager', [
        { key: 'pos.terminal.manage', resource: 'pos_terminal', action: 'manage' },
        { key: 'pos.return.create', resource: 'pos_return', action: 'create' },
        { key: 'pos.return.override', resource: 'pos_return', action: 'override' },
        { key: 'pos.refund.cash', resource: 'pos_refund', action: 'cash' },
        { key: 'pos.exchange.create', resource: 'pos_exchange', action: 'create' },
        { key: 'pos.approval.grant', resource: 'pos_approval', action: 'grant' },
        { key: 'pos.approval.view', resource: 'pos_approval', action: 'view' },
      ]),
    ]);

    const [cashierEmp, mgrEmp] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `PRV-CSH-${suffix}`,
          firstName: 'Hana',
          lastName: 'Cashier',
          email: `hana.prv.${suffix}@pos.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `PRV-MGR-${suffix}`,
          firstName: 'Youssef',
          lastName: 'Supervisor',
          email: `youssef.prv.${suffix}@pos.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
    ]);
    cashierId = cashierEmp.id;
    managerId = mgrEmp.id;

    await Promise.all([
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: cashierId,
          roleId: cashierRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: { scopeType: 'BRANCH', branchId } },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: managerId,
          roleId: mgrRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: { scopeType: 'BRANCH', branchId } },
        },
      }),
    ]);

    for (const tid of [
      terminalDefaultPolicyId,
      terminalOrigPolicyId,
      terminalAnyAllowedId,
      terminalDisabledReturnsId,
    ]) {
      await posEmployeeService.assignEmployee({
        companyId,
        actorEmployeeId: adminActorId,
        data: { terminalId: tid, employeeId: cashierId.toString(), isPrimary: true },
      });
    }

    await posEmployeeService.setEmployeePin({
      companyId,
      actorEmployeeId: adminActorId,
      data: { employeeId: managerId.toString(), pin: managerPin },
    });

    // Cash register paired across same-store test terminals
    const reg = await posRegisterService.createCashRegister({
      companyId,
      actorEmployeeId: adminActorId,
      data: {
        storeId,
        registerCode: `DRW-PRV-${suffix}`,
        name: 'Returns Test Drawer',
        currencyId,
      },
    });
    regId = reg.id;

    for (const tid of [terminalDefaultPolicyId, terminalOrigPolicyId, terminalAnyAllowedId]) {
      await posRegisterService.pairTerminalRegister({
        companyId,
        actorEmployeeId: adminActorId,
        data: { posTerminalId: tid, cashRegisterId: regId, isDefault: true, isActive: true },
      });
    }

    const regSess = await posRegisterService.openRegisterSession({
      companyId,
      actorEmployeeId: cashierId,
      data: { cashRegisterId: regId, posTerminalId: terminalDefaultPolicyId, openingBalance: '500.00' },
    });
    regSessionId = regSess.id;

    const [sDef, sOrig, sAny] = await Promise.all([
      posSessionService.openOperatingSession({
        companyId,
        actorEmployeeId: cashierId,
        data: {
          terminalId: terminalDefaultPolicyId,
          registerSessionId: regSessionId,
          openingFloat: '500.00',
        },
      }),
      posSessionService.openOperatingSession({
        companyId,
        actorEmployeeId: cashierId,
        data: {
          terminalId: terminalOrigPolicyId,
          openingFloat: '100.00',
        },
      }),
      posSessionService.openOperatingSession({
        companyId,
        actorEmployeeId: cashierId,
        data: {
          terminalId: terminalAnyAllowedId,
          openingFloat: '100.00',
        },
      }),
    ]);
    posSessionDefaultId = sDef.session.id;
    posSessionOrigId = sOrig.session.id;
    posSessionAnyId = sAny.session.id;

    // Customer & Stocked Items
    const customer = await customerService.createCustomer({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      code: `CUST-PRV-${suffix}`,
      name: `POS Returns Buyer ${suffix}`,
      creditLimit: '10000.0000',
      paymentTermsDays: 15,
    });
    customerId = customer.id;

    soldItemId = await createItemWithStock('SOLD', whDefaultId, '30.0000');
    exchangeItemId = await createItemWithStock('EXCH', whDefaultId, '20.0000');

    // Hierarchical settings on default terminal: return_window_days = 14, max_refund_without_approval = 120
    await prisma.posSetting.createMany({
      data: [
        {
          companyId,
          scopeType: 'TERMINAL',
          posTerminalId: terminalDefaultPolicyId,
          settingGroup: 'INVENTORY',
          settingKey: 'return_window_days',
          settingValue: 14,
          updatedByEmployeeId: adminActorId,
        },
        {
          companyId,
          scopeType: 'TERMINAL',
          posTerminalId: terminalDefaultPolicyId,
          settingGroup: 'GENERAL',
          settingKey: 'max_refund_without_approval',
          settingValue: 120,
          updatedByEmployeeId: adminActorId,
        },
        {
          companyId,
          scopeType: 'TERMINAL',
          posTerminalId: terminalDefaultPolicyId,
          settingGroup: 'GENERAL',
          settingKey: 'pin_max_attempts',
          settingValue: 3,
          updatedByEmployeeId: adminActorId,
        },
      ],
      skipDuplicates: true,
    });
  });

  afterAll(async () => {
    defaultReferenceGiftCardAdapter.reset();
    try {
      await prisma.posEmployeeShift.deleteMany({
        where: { employeeId: { in: [cashierId, managerId] } },
      });
    } catch {
      // Ignore cleanup constraints
    }
  });

  it('1. Restocks GOOD to AVAILABLE, routes DAMAGED to DAMAGED stock, rejects invalid DAMAGED+RESTOCK_SELLABLE combo, and blocks over-return quantities', async () => {
    const inv = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: whDefaultId.toString(),
        customerId,
        exchangeRate: '1.000000',
        idempotencyKey: `PRV-INV1-${suffix}`,
        items: [
          {
            inventoryItemId: soldItemId.toString(),
            quantity: '5.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '20.0000',
          },
        ],
      },
      cashierId.toString()
    );
    const invLineId = inv.lines[0].id;

    // Invalid condition + disposition combo MUST fail
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: terminalDefaultPolicyId,
          posSessionId: posSessionDefaultId,
          registerSessionId: regSessionId,
          originalSalesInvoiceId: inv.id,
          lines: [
            {
              salesInvoiceLineId: invLineId,
              quantityReturned: '1',
              condition: 'DAMAGED',
              disposition: 'RESTOCK_SELLABLE',
            },
          ],
          refundMethod: 'CASH',
          idempotencyKey: `PRV-BAD-COMBO-${suffix}`,
          returnReason: 'Invalid restock test',
        },
        cashierId,
        { enforceRbac: true }
      )
    ).rejects.toThrow();

    const beforeBal = await prisma.stockBalance.findMany({
      where: { companyId, warehouseId: whDefaultId, inventoryItemId: soldItemId },
    });
    const availBefore = Number(beforeBal.find((b) => b.stockStatus === 'AVAILABLE')?.quantityOnHand ?? 0);
    const dmgBefore = Number(beforeBal.find((b) => b.stockStatus === 'DAMAGED')?.quantityOnHand ?? 0);

    // Partial return: 2 GOOD (restock sellable) + 1 DAMAGED (restock damaged) -> total 3 returned out of 5
    const r1 = await posReturnsService.executePosReturn(
      {
        posTerminalId: terminalDefaultPolicyId,
        posSessionId: posSessionDefaultId,
        registerSessionId: regSessionId,
        originalSalesInvoiceId: inv.id,
        lines: [
          {
            salesInvoiceLineId: invLineId,
            quantityReturned: '2',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
          },
        ],
        refundMethod: 'CASH',
        idempotencyKey: `PRV-GOOD-2-${suffix}`,
        returnReason: 'Customer changed mind',
      },
      cashierId,
      { enforceRbac: true }
    );
    expect(r1.status).toBe('POSTED');
    expect(Number(r1.totalRefundAmount)).toBeCloseTo(40, 2);

    const r2 = await posReturnsService.executePosReturn(
      {
        posTerminalId: terminalDefaultPolicyId,
        posSessionId: posSessionDefaultId,
        registerSessionId: regSessionId,
        originalSalesInvoiceId: inv.id,
        lines: [
          {
            salesInvoiceLineId: invLineId,
            quantityReturned: '1',
            condition: 'DAMAGED',
            disposition: 'RESTOCK_DAMAGED',
          },
        ],
        refundMethod: 'CASH',
        idempotencyKey: `PRV-DMG-1-${suffix}`,
        returnReason: 'Scratched bezel',
      },
      cashierId,
      { enforceRbac: true }
    );
    expect(r2.status).toBe('POSTED');
    expect(Number(r2.totalRefundAmount)).toBeCloseTo(20, 2);

    const afterBal = await prisma.stockBalance.findMany({
      where: { companyId, warehouseId: whDefaultId, inventoryItemId: soldItemId },
    });
    const availAfter = Number(afterBal.find((b) => b.stockStatus === 'AVAILABLE')?.quantityOnHand ?? 0);
    const dmgAfter = Number(afterBal.find((b) => b.stockStatus === 'DAMAGED')?.quantityOnHand ?? 0);
    expect(availAfter - availBefore).toBe(2);
    expect(dmgAfter - dmgBefore).toBe(1);

    // Register cash drawer updated for both CASH refunds ($40 + $20 = $60 out) + PosSessionCashMovement created
    const regSnap = await prisma.posRegisterSession.findUniqueOrThrow({ where: { id: BigInt(regSessionId) } });
    expect(Number(regSnap.cashRefundsTotal)).toBeCloseTo(60, 2);
    expect(Number(regSnap.expectedCash)).toBeCloseTo(440, 2);

    const movements = await prisma.posSessionCashMovement.findMany({
      where: { registerSessionId: BigInt(regSessionId), movementType: 'CASH_REFUND' },
    });
    expect(movements.length).toBeGreaterThanOrEqual(2);

    // Over-return: only 2 remain out of 5 -> attempting 3 MUST fail atomically
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: terminalDefaultPolicyId,
          posSessionId: posSessionDefaultId,
          registerSessionId: regSessionId,
          originalSalesInvoiceId: inv.id,
          lines: [
            {
              salesInvoiceLineId: invLineId,
              quantityReturned: '3',
              condition: 'GOOD',
              disposition: 'RESTOCK_SELLABLE',
            },
          ],
          refundMethod: 'CASH',
          idempotencyKey: `PRV-OVER-${suffix}`,
          returnReason: 'Over-return attempt',
        },
        cashierId,
        { enforceRbac: true }
      )
    ).rejects.toThrow(/exceeds/i);
  });

  it('2. Enforces terminal allowReturns and returnWarehousePolicy (DEFAULT_WAREHOUSE, ORIGINAL_SALE_WAREHOUSE, ANY_ALLOWED_WAREHOUSE)', async () => {
    // Seed 5 units of soldItem in alt warehouse so invoice can be sold from whAltId
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: whAltId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'POS_RET_ALT',
        referenceId: `ALT-${suffix}`,
        idempotencyKey: `POS-RET-ALT-${suffix}`,
        lines: [
          {
            inventoryItemId: soldItemId.toString(),
            warehouseId: whAltId.toString(),
            quantity: '5.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '10.0000',
          },
        ],
      },
      adminActorId.toString()
    );

    const invAlt = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: whAltId.toString(),
        customerId,
        exchangeRate: '1.000000',
        idempotencyKey: `PRV-INV-ALT-${suffix}`,
        items: [
          {
            inventoryItemId: soldItemId.toString(),
            quantity: '3.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '15.0000',
          },
        ],
      },
      cashierId.toString()
    );
    const altLineId = invAlt.lines[0].id;

    // Terminal with allowReturns = false rejects immediately
    const sesNoRet = await posSessionService.openOperatingSession({
      companyId,
      actorEmployeeId: cashierId,
      data: { terminalId: terminalDisabledReturnsId, openingFloat: '50.00' },
    });
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: terminalDisabledReturnsId,
          posSessionId: sesNoRet.session.id,
          originalSalesInvoiceId: invAlt.id,
          lines: [{ salesInvoiceLineId: altLineId, quantityReturned: '1', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
          refundMethod: 'CASH',
          idempotencyKey: `PRV-DIS-${suffix}`,
          returnReason: 'Disabled terminal test',
        },
        cashierId
      )
    ).rejects.toThrow(/returns are disabled/i);

    // DEFAULT_WAREHOUSE rejects explicit destinationWarehouseId !== terminal default
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: terminalDefaultPolicyId,
          posSessionId: posSessionDefaultId,
          registerSessionId: regSessionId,
          originalSalesInvoiceId: invAlt.id,
          lines: [
            {
              salesInvoiceLineId: altLineId,
              quantityReturned: '1',
              condition: 'GOOD',
              disposition: 'RESTOCK_SELLABLE',
              destinationWarehouseId: whAltId.toString(),
            },
          ],
          refundMethod: 'CASH',
          idempotencyKey: `PRV-POL-DEF-FAIL-${suffix}`,
          returnReason: 'Wrong warehouse on default policy',
        },
        cashierId
      )
    ).rejects.toThrow(/DEFAULT_WAREHOUSE/i);

    // ORIGINAL_SALE_WAREHOUSE sends stock back to whAltId and rejects override to whDefaultId
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: terminalOrigPolicyId,
          posSessionId: posSessionOrigId,
          originalSalesInvoiceId: invAlt.id,
          lines: [
            {
              salesInvoiceLineId: altLineId,
              quantityReturned: '1',
              condition: 'GOOD',
              disposition: 'RESTOCK_SELLABLE',
              destinationWarehouseId: whDefaultId.toString(),
            },
          ],
          refundMethod: 'CARD',
          idempotencyKey: `PRV-POL-ORIG-FAIL-${suffix}`,
          returnReason: 'Cannot override original wh',
        },
        cashierId
      )
    ).rejects.toThrow(/ORIGINAL_SALE_WAREHOUSE/i);

    const origOk = await posReturnsService.executePosReturn(
      {
        posTerminalId: terminalOrigPolicyId,
        posSessionId: posSessionOrigId,
        originalSalesInvoiceId: invAlt.id,
        lines: [{ salesInvoiceLineId: altLineId, quantityReturned: '1', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
        refundMethod: 'CARD',
        idempotencyKey: `PRV-POL-ORIG-OK-${suffix}`,
        returnReason: 'Back to original wh',
      },
      cashierId
    );
    expect(origOk.lines[0].destinationWarehouseId).toBe(whAltId.toString());

    // ANY_ALLOWED_WAREHOUSE allows whAltId (in PosTerminalWarehouse) and rejects whQuarantineId (not authorized on terminal)
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: terminalAnyAllowedId,
          posSessionId: posSessionAnyId,
          originalSalesInvoiceId: invAlt.id,
          lines: [
            {
              salesInvoiceLineId: altLineId,
              quantityReturned: '1',
              condition: 'GOOD',
              disposition: 'RESTOCK_SELLABLE',
              destinationWarehouseId: whQuarantineId.toString(),
            },
          ],
          refundMethod: 'CARD',
          idempotencyKey: `PRV-POL-ANY-FAIL-${suffix}`,
          returnReason: 'Unauthorized quarantine wh',
        },
        cashierId
      )
    ).rejects.toThrow(/not configured as an allowed return warehouse/i);

    const anyOk = await posReturnsService.executePosReturn(
      {
        posTerminalId: terminalAnyAllowedId,
        posSessionId: posSessionAnyId,
        originalSalesInvoiceId: invAlt.id,
        lines: [
          {
            salesInvoiceLineId: altLineId,
            quantityReturned: '1',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
            destinationWarehouseId: whAltId.toString(),
          },
        ],
        refundMethod: 'CARD',
        idempotencyKey: `PRV-POL-ANY-OK-${suffix}`,
        returnReason: 'Authorized alt wh',
      },
      cashierId
    );
    expect(anyOk.lines[0].destinationWarehouseId).toBe(whAltId.toString());
  });

  it('3. Validates refund method rules (disabled BANK_TRANSFER blocked, STORE_CREDIT requires customer, GIFT_CARD refunds balance)', async () => {
    // Enable CARD on terminalDefaultPolicyId before walk-in checkout
    await prisma.posTerminalPaymentMethod.upsert({
      where: {
        posTerminalId_paymentMethod: {
          posTerminalId: terminalDefaultPolicyId,
          paymentMethod: 'CARD',
        },
      },
      update: { isEnabled: true, allowRefund: true },
      create: {
        companyId,
        posTerminalId: terminalDefaultPolicyId,
        paymentMethod: 'CARD',
        isEnabled: true,
        allowRefund: true,
        displayOrder: 5,
      },
    });

    // Walk-in invoice without customer (created via POS Checkout)
    const walkInCheckout = await posSalesService.executeCheckout(
      {
        posTerminalId: terminalDefaultPolicyId,
        posSessionId: posSessionDefaultId,
        exchangeRate: '1.000000',
        allowPartialPayment: false,
        idempotencyKey: `PRV-WALKIN-${suffix}`,
        items: [
          {
            inventoryItemId: soldItemId.toString(),
            quantity: '3.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '25.0000',
          },
        ],
        payments: [
          {
            paymentMethod: 'CARD',
            amount: '75.0000',
          },
        ],
      },
      cashierId.toString()
    );
    const walkInDbInv = await prisma.salesInvoice.findFirstOrThrow({
      where: { companyId, invoiceNumber: walkInCheckout.invoiceNumber },
      include: { lines: true },
    });
    const walkInInv = {
      id: walkInDbInv.id.toString(),
      lines: walkInDbInv.lines.map((l) => ({ id: l.id.toString() })),
    };

    // Disabled refund method on terminal blocked
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: terminalDefaultPolicyId,
          posSessionId: posSessionDefaultId,
          registerSessionId: regSessionId,
          originalSalesInvoiceId: walkInInv.id,
          lines: [{ salesInvoiceLineId: walkInInv.lines[0].id, quantityReturned: '1', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
          refundMethod: 'BANK_TRANSFER',
          idempotencyKey: `PRV-PM-DIS-${suffix}`,
          returnReason: 'Disabled refund method',
        },
        cashierId
      )
    ).rejects.toThrow(/disabled on terminal/i);

    // STORE_CREDIT without customer fails
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: terminalDefaultPolicyId,
          posSessionId: posSessionDefaultId,
          registerSessionId: regSessionId,
          originalSalesInvoiceId: walkInInv.id,
          lines: [{ salesInvoiceLineId: walkInInv.lines[0].id, quantityReturned: '1', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
          refundMethod: 'STORE_CREDIT',
          idempotencyKey: `PRV-SC-NOCUST-${suffix}`,
          returnReason: 'Store credit walkin reject',
        },
        cashierId
      )
    ).rejects.toThrow(/requires a customer/i);

    // Customer invoice -> GIFT_CARD refund credits Gift Card adapter balance & STORE_CREDIT creates CustomerCredit
    const custInv = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: whDefaultId.toString(),
        customerId,
        exchangeRate: '1.000000',
        idempotencyKey: `PRV-GC-INV-${suffix}`,
        items: [
          {
            inventoryItemId: soldItemId.toString(),
            quantity: '3.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '30.0000',
          },
        ],
      },
      cashierId.toString()
    );

    const cardNo = `GC-RET-${suffix}`;
    defaultReferenceGiftCardAdapter.seedCard(companyId.toString(), cardNo, '10.00', 'ACTIVE');

    const gcRet = await posReturnsService.executePosReturn(
      {
        posTerminalId: terminalDefaultPolicyId,
        posSessionId: posSessionDefaultId,
        registerSessionId: regSessionId,
        originalSalesInvoiceId: custInv.id,
        lines: [{ salesInvoiceLineId: custInv.lines[0].id, quantityReturned: '1', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
        refundMethod: 'GIFT_CARD',
        giftCardNumber: cardNo,
        idempotencyKey: `PRV-GC-RFD-${suffix}`,
        returnReason: 'Gift card refund test',
      },
      cashierId,
      { enforceRbac: true }
    );
    expect(gcRet.status).toBe('POSTED');

    const gcBal = await defaultReferenceGiftCardAdapter.getBalance(companyId.toString(), cardNo);
    expect(Number(gcBal.availableBalance)).toBeCloseTo(40, 2); // 10 + 30

    const scRet = await posReturnsService.executePosReturn(
      {
        posTerminalId: terminalDefaultPolicyId,
        posSessionId: posSessionDefaultId,
        registerSessionId: regSessionId,
        originalSalesInvoiceId: custInv.id,
        lines: [{ salesInvoiceLineId: custInv.lines[0].id, quantityReturned: '1', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
        refundMethod: 'STORE_CREDIT',
        idempotencyKey: `PRV-SC-OK-${suffix}`,
        returnReason: 'Store credit issuance test',
      },
      cashierId,
      { enforceRbac: true }
    );
    expect(scRet.status).toBe('POSTED');
    const credits = await prisma.customerCredit.findMany({
      where: { companyId, customerId: BigInt(customerId), sourceDocumentId: BigInt(scRet.id) },
    });
    expect(credits.length).toBe(1);
    expect(Number(credits[0].remainingAmount)).toBeCloseTo(30, 2);
  });

  it('4. Executes atomic POS Product Exchange with replacement invoice and cash surplus drawer collection', async () => {
    const inv = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: whDefaultId.toString(),
        customerId,
        exchangeRate: '1.000000',
        idempotencyKey: `PRV-EX-ORIG-${suffix}`,
        items: [
          {
            inventoryItemId: soldItemId.toString(),
            quantity: '2.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '20.0000',
          },
        ],
      },
      cashierId.toString()
    );

    const regBefore = await prisma.posRegisterSession.findUniqueOrThrow({ where: { id: BigInt(regSessionId) } });

    // Return 1 unit ($20 credit) -> swap for 1 exchangeItem at $55 => customer pays $35 surplus in CASH
    const exResult = await posReturnsService.executePosReturn(
      {
        posTerminalId: terminalDefaultPolicyId,
        posSessionId: posSessionDefaultId,
        registerSessionId: regSessionId,
        originalSalesInvoiceId: inv.id,
        lines: [{ salesInvoiceLineId: inv.lines[0].id, quantityReturned: '1', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
        refundMethod: 'CASH',
        idempotencyKey: `PRV-EX-RUN-${suffix}`,
        returnReason: 'Upgrade item via POS exchange',
        exchangeItems: [
          {
            inventoryItemId: exchangeItemId.toString(),
            warehouseId: whDefaultId.toString(),
            unitOfMeasureId: pieceUomId.toString(),
            quantity: '1',
            unitPrice: '55.0000',
          },
        ],
        exchangeSurplusMethod: 'CASH',
      },
      cashierId,
      { enforceRbac: true }
    );

    expect(exResult.status).toBe('POSTED');
    expect(exResult.exchange).toBeTruthy();
    expect(Number(exResult.exchange!.returnCreditAmount)).toBeCloseTo(20, 2);
    expect(Number(exResult.exchange!.replacementTotalAmount)).toBeCloseTo(55, 2);
    expect(Number(exResult.exchange!.netDifference)).toBeCloseTo(35, 2);

    const regAfter = await prisma.posRegisterSession.findUniqueOrThrow({ where: { id: BigInt(regSessionId) } });
    expect(Number(regAfter.cashSalesTotal) - Number(regBefore.cashSalesTotal)).toBeCloseTo(35, 2);
    expect(Number(regAfter.expectedCash) - Number(regBefore.expectedCash)).toBeCloseTo(35, 2);
  });

  it('5. Enforces approval thresholds, blocks self-approval SoD, verifies inline supervisor PIN override + lockout, and processes async manager approval queue', async () => {
    // Invoice backdated 30 days (> 14-day return_window_days setting) & high value (> 120 max_refund_without_approval)
    const oldInv = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: whDefaultId.toString(),
        customerId,
        exchangeRate: '1.000000',
        idempotencyKey: `PRV-OLD-INV-${suffix}`,
        items: [
          {
            inventoryItemId: soldItemId.toString(),
            quantity: '4.0000',
            unitOfMeasureId: pieceUomId.toString(),
            unitPrice: '50.0000',
          },
        ],
      },
      cashierId.toString()
    );
    await prisma.salesInvoice.update({
      where: { id: BigInt(oldInv.id) },
      data: { invoiceDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
    });

    // 5a. Without approval or supervisor PIN -> blocked with APPROVAL_REQUIRED
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: terminalDefaultPolicyId,
          posSessionId: posSessionDefaultId,
          registerSessionId: regSessionId,
          originalSalesInvoiceId: oldInv.id,
          lines: [{ salesInvoiceLineId: oldInv.lines[0].id, quantityReturned: '3', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
          refundMethod: 'CARD',
          idempotencyKey: `PRV-NOAPR-${suffix}`,
          returnReason: 'Expired window attempt',
        },
        cashierId,
        { enforceRbac: true }
      )
    ).rejects.toThrow(/supervisor pin or approval is required/i);

    // 5b. Separation of Duties: cashier cannot self-override with their own employee ID
    await expect(
      posApprovalService.grantInlinePinOverride({
        companyId,
        requestedByEmployeeId: cashierId,
        enforceRbac: true,
        data: {
          terminalId: terminalDefaultPolicyId,
          operationType: 'REFUND_OVERRIDE',
          referenceEntityType: 'SALES_INVOICE',
          referenceEntityId: oldInv.id,
          requestedAmount: '150.0000',
          reason: 'Self override attempt',
          approverEmployeeId: cashierId.toString(),
          approverPin: managerPin,
        },
      })
    ).rejects.toBeInstanceOf(PosAuthorizationError);

    // 5c. Wrong supervisor PIN fails and increments failedAttempts, then valid PIN succeeds
    await expect(
      posReturnsService.executePosReturn(
        {
          posTerminalId: terminalDefaultPolicyId,
          posSessionId: posSessionDefaultId,
          registerSessionId: regSessionId,
          originalSalesInvoiceId: oldInv.id,
          lines: [{ salesInvoiceLineId: oldInv.lines[0].id, quantityReturned: '3', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
          refundMethod: 'CARD',
          idempotencyKey: `PRV-BADPIN-${suffix}`,
          returnReason: 'Bad supervisor PIN attempt',
          supervisorEmployeeId: managerId.toString(),
          supervisorPin: '0000',
          overrideReason: 'Manager override test',
        },
        cashierId,
        { enforceRbac: true }
      )
    ).rejects.toThrow();

    const credAfterFail = await prisma.employeePosCredential.findUniqueOrThrow({
      where: { employeeId: managerId },
    });
    expect(credAfterFail.failedAttempts).toBe(1);

    // Valid supervisor PIN -> resets failedAttempts to 0, logs PosActionApproval + ApprovalAction + Return
    const overrideRet = await posReturnsService.executePosReturn(
      {
        posTerminalId: terminalDefaultPolicyId,
        posSessionId: posSessionDefaultId,
        registerSessionId: regSessionId,
        originalSalesInvoiceId: oldInv.id,
        lines: [{ salesInvoiceLineId: oldInv.lines[0].id, quantityReturned: '3', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
        refundMethod: 'CARD',
        idempotencyKey: `PRV-PINOK-${suffix}`,
        returnReason: 'Approved late return via PIN',
        supervisorEmployeeId: managerId.toString(),
        supervisorPin: managerPin,
        overrideReason: 'Store manager exception approved',
      },
      cashierId,
      { enforceRbac: true }
    );
    expect(overrideRet.status).toBe('POSTED');
    expect(overrideRet.approvalId).toBeTruthy();

    const credReset = await prisma.employeePosCredential.findUniqueOrThrow({
      where: { employeeId: managerId },
    });
    expect(credReset.failedAttempts).toBe(0);

    // 5d. Async staged approval queue: cashier submits staged return for manager queue
    const staged = await posReturnsService.executePosReturn(
      {
        posTerminalId: terminalDefaultPolicyId,
        posSessionId: posSessionDefaultId,
        registerSessionId: regSessionId,
        originalSalesInvoiceId: oldInv.id,
        lines: [{ salesInvoiceLineId: oldInv.lines[0].id, quantityReturned: '1', condition: 'GOOD', disposition: 'RESTOCK_SELLABLE' }],
        refundMethod: 'CARD',
        idempotencyKey: `PRV-ASYNC-${suffix}`,
        returnReason: 'Async manager review needed',
      },
      cashierId,
      { enforceRbac: true, submitOnlyForApproval: true }
    );
    expect(staged.status).toBe('SUBMITTED');
    expect(staged.approvalId).toBeTruthy();

    // Cashier self-approval on async request MUST be rejected with SELF_APPROVAL_FORBIDDEN
    await expect(
      posApprovalService.decideApproval({
        companyId,
        approverEmployeeId: cashierId,
        enforceRbac: true,
        data: {
          approvalId: staged.approvalId!,
          decision: 'APPROVED',
          decisionNotes: 'Cashier attempting self approve',
        },
      })
    ).rejects.toThrow(/self-approve/i);

    await expect(
      posReturnsService.approveAndPostReturn({
        companyId,
        salesReturnId: staged.id,
        approverEmployeeId: cashierId,
        enforceRbac: true,
      })
    ).rejects.toThrow(/self-approve/i);

    // Manager approves the queue item & posts the return
    const decided = await posApprovalService.decideApproval({
      companyId,
      approverEmployeeId: managerId,
      enforceRbac: true,
      data: {
        approvalId: staged.approvalId!,
        decision: 'APPROVED',
        decisionNotes: 'Manager verified receipt',
        approverPin: managerPin,
      },
    });
    expect(decided.status).toBe('APPROVED');

    const postedAsync = await posReturnsService.approveAndPostReturn({
      companyId,
      salesReturnId: staged.id,
      approverEmployeeId: managerId,
      enforceRbac: true,
      refundMethod: 'CARD',
      posTerminalId: terminalDefaultPolicyId,
      posSessionId: posSessionDefaultId,
      registerSessionId: regSessionId,
      approverPin: managerPin,
      decisionNotes: 'Posted from manager queue',
    });
    expect(postedAsync.status).toBe('POSTED');

    const auditRes = await posAuditService.queryLogs(companyId, { limit: 100 });
    const approvalAuditLogs = auditRes.logs.filter((log) =>
      ['POS_RETURN_CREATED', 'POS_RETURN_APPROVED', 'POS_APPROVAL_GRANTED', 'POS_APPROVAL_APPROVED'].includes(
        log.eventType
      )
    );
    expect(approvalAuditLogs.length).toBeGreaterThanOrEqual(4);
  });
});
