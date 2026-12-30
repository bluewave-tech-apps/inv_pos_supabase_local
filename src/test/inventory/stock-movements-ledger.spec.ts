/**
 * Comprehensive Integration Tests: Stock Ledger & Movements Workbench
 * Covers:
 * - Specs 007-stock-balance-engine (US5, US7, US10)
 * - Specs 011-inventory-transfers (US4, US5, US8, US9, US10, FR-029)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { InventoryLedgerService } from '@/modules/stock-balance/services/inventory-ledger.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferDispatchService } from '@/modules/transfers/services/transfer-dispatch.service';
import { transferReceivingService } from '@/modules/transfers/services/transfer-receiving.service';

describe('Stock Ledger & Movements Workbench (007 + 011 Integration)', () => {
  const postingEngine = new StockPostingEngine();
  const ledgerService = new InventoryLedgerService();
  const suffix = `${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

  let companyId: bigint;
  let branchAId: bigint;
  let branchBId: bigint;
  let wh1Id: bigint;
  let wh2Id: bigint;
  let wh3Id: bigint;
  let transitWhId: bigint;
  let requesterEmpId: bigint;
  let approverEmpId: bigint;
  let scopedEmpWh1Id: bigint;
  let inventoryItemId: bigint;
  let uomId: bigint;

  let dispatchTxId: string;
  let receiptTxId: string;
  let adjustmentTxId: string;
  let wh1TransferLedgerEntryId: string;
  let transitTransferLedgerEntryId: string;
  let wh3PhysicalLedgerEntryId: string;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({
      where: {
        isActive: true,
        branches: { some: { isActive: true, warehouses: { some: {} } } },
      },
      orderBy: { id: 'asc' },
    });
    companyId = company.id;

    const branches = await prisma.branch.findMany({
      where: { companyId, isActive: true },
      include: { warehouses: true },
      take: 2,
    });
    if (branches.length < 1) {
      throw new Error('At least 1 active branch required.');
    }
    branchAId = branches[0].id;
    branchBId = branches.length > 1 ? branches[1].id : branches[0].id;

    const baseWh = await prisma.warehouse.findFirstOrThrow({
      where: { branch: { companyId } },
    });

    const settings = await transferSettingsService.getOrCreateSettings(companyId);
    transitWhId = BigInt(settings.transitWarehouseId);

    // Create 3 distinct warehouses for scoping + transfer testing
    const createWh = async (code: string, name: string, branchId: bigint) =>
      prisma.warehouse.create({
        data: {
          branchId,
          warehouseCode: code,
          name,
          warehouseTypeId: baseWh.warehouseTypeId,
          warehouseStatusId: baseWh.warehouseStatusId,
        },
      });

    const wh1 = await createWh(`WH-MOV1-${suffix}`, `Movements Source WH1 ${suffix}`, branchAId);
    const wh2 = await createWh(`WH-MOV2-${suffix}`, `Movements Dest WH2 ${suffix}`, branchAId);
    const wh3 = await createWh(`WH-MOV3-${suffix}`, `Movements Isolated WH3 ${suffix}`, branchBId);
    wh1Id = wh1.id;
    wh2Id = wh2.id;
    wh3Id = wh3.id;

    // Create Employees
    const createEmp = async (tag: string, branchId: bigint) =>
      prisma.employee.create({
        data: {
          employeeNumber: `EMP-MOV-${tag}-${suffix}`,
          firstName: `Mov-${tag}`,
          lastName: 'Tester',
          email: `mov-${tag.toLowerCase()}-${suffix}@example.com`,
          status: 'ACTIVE',
          primaryBranchId: branchId,
        },
      });

    requesterEmpId = (await createEmp('REQ', branchAId)).id;
    approverEmpId = (await createEmp('APP', branchAId)).id;
    const scopedEmp = await createEmp('SCP1', branchAId);
    scopedEmpWh1Id = scopedEmp.id;

    // Assign RBAC Role scoped strictly to wh1Id for scopedEmpWh1Id
    let role = await prisma.role.findFirst({ where: { key: 'warehouse_supervisor' } });
    if (!role) {
      role = await prisma.role.findFirstOrThrow();
    }
    const assignment = await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: scopedEmpWh1Id,
        roleId: role.id,
        scopeType: 'WAREHOUSE',
        status: 'ACTIVE',
      },
    });
    await prisma.assignmentScope.create({
      data: {
        assignmentId: assignment.id,
        scopeType: 'WAREHOUSE',
        warehouseId: wh1Id,
      },
    });

    // Create test product, variant & item
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-MOV-${suffix}`,
        name: `Movements Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-MOV-${suffix}`,
      },
    });
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-MOV-${suffix}`,
        variantName: 'Default Variant',
        sku: `VSKU-MOV-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });
    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-MOV-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    // 1. Opening Stock in WH1 (100 units @ 25.0000) and WH3 (40 units @ 25.0000)
    await postingEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: wh1Id.toString(),
        transactionType: 'OPENING_BALANCE',
        transactionDate: new Date(Date.now() - 60_000).toISOString(),
        idempotencyKey: `idemp-mov-open1-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: wh1Id.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '100.0000',
            direction: 'IN',
            unitCost: '25.0000',
          },
        ],
      },
      requesterEmpId.toString()
    );

    const open3 = await postingEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: wh3Id.toString(),
        transactionType: 'OPENING_BALANCE',
        transactionDate: new Date(Date.now() - 55_000).toISOString(),
        idempotencyKey: `idemp-mov-open3-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: wh3Id.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '40.0000',
            direction: 'IN',
            unitCost: '25.0000',
          },
        ],
      },
      requesterEmpId.toString()
    );
    wh3PhysicalLedgerEntryId = open3.ledgerEntryIds[0];

    // 2. Execute 011 Transfer WH1 -> WH2 (20 units) with Dispatch + Partial/Damaged Receipt (12 good, 3 damaged, 5 in transit)
    const trf = await transferRequestService.createTransferRequest({
      companyId: companyId.toString(),
      sourceWarehouseId: wh1Id.toString(),
      destinationWarehouseId: wh2Id.toString(),
      priority: 'HIGH',
      submitImmediately: true,
      requestedByEmployeeId: requesterEmpId.toString(),
      items: [
        {
          inventoryItemId: inventoryItemId.toString(),
          uomId: uomId.toString(),
          quantityRequested: '20.0000',
        },
      ],
    });

    await transferApprovalService.approveTransfer({
      transferId: trf.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approverEmpId.toString(),
      approvalLevel: 1,
    });

    const transferItemId = trf.items[0].id.toString();

    const dspRes = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchedByEmployeeId: requesterEmpId.toString(),
      carrierName: 'Nile Logistics',
      driverName: 'Karim Hassan',
      vehiclePlateNumber: 'CAI-9012',
      trackingNumber: `TRK-MOV-${suffix}`,
      idempotencyKey: `idemp-mov-dsp-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityDispatched: '20.0000',
        },
      ],
    });
    dispatchTxId = dspRes.inventoryTransactionId!;

    const rcvRes = await transferReceivingService.postReceipt({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchId: dspRes.dispatch.id.toString(),
      receivedByEmployeeId: approverEmpId.toString(),
      isFinalReceiptForShipment: false,
      idempotencyKey: `idemp-mov-rcv-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityReceivedGood: '12.0000',
          quantityReceivedDamaged: '3.0000',
          damageReason: 'Crushed outer carton during transit',
          damagePhotoUrls: ['https://example.com/damage-proof.jpg'],
        },
      ],
    });
    receiptTxId = rcvRes.inventoryTransactionId!;

    // Capture ledger entry IDs for dispatch (WH1 OUT & Virtual Transit IN)
    const dispatchLedgerRows = await prisma.inventoryLedgerEntry.findMany({
      where: { transactionId: BigInt(dispatchTxId) },
      orderBy: { id: 'asc' },
    });
    wh1TransferLedgerEntryId = dispatchLedgerRows
      .find((r) => r.warehouseId === wh1Id)!
      .id.toString();
    transitTransferLedgerEntryId = dispatchLedgerRows
      .find((r) => r.warehouseId === transitWhId)!
      .id.toString();

    // 3. Post a manual STOCK_ADJUSTMENT in WH1 (-2 units)
    const adjRes = await postingEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: wh1Id.toString(),
        transactionType: 'STOCK_ADJUSTMENT',
        referenceType: 'CYCLE_COUNT_CORRECTION',
        notes: '[CYCLE_COUNT_CORRECTION] Shelf audit adjustment',
        idempotencyKey: `idemp-mov-adj-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: wh1Id.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '2.0000',
            direction: 'OUT',
            unitCost: '25.0000',
          },
        ],
      },
      requesterEmpId.toString()
    );
    adjustmentTxId = adjRes.transactionId;
  });

  it('populates warehouseCode, filters by category & transitView, and resolves sourceDocument deep links', async () => {
    const allRes = await ledgerService.getLedgerEntries({
      companyId: companyId.toString(),
      inventoryItemId: inventoryItemId.toString(),
      pageSize: 50,
    });
    expect(allRes.data.length).toBeGreaterThanOrEqual(7);
    for (const row of allRes.data) {
      expect(row.warehouseCode).toBeTruthy();
    }

    // Transit View: TRANSIT_ONLY
    const transitOnly = await ledgerService.getLedgerEntries({
      companyId: companyId.toString(),
      inventoryItemId: inventoryItemId.toString(),
      transitView: 'TRANSIT_ONLY',
      pageSize: 50,
    });
    expect(transitOnly.data.length).toBe(2); // Dispatch IN (+20) and Receipt OUT (-15)
    expect(transitOnly.data.every((r) => r.isVirtualTransit)).toBe(true);

    // Transit View: PHYSICAL_ONLY
    const physicalOnly = await ledgerService.getLedgerEntries({
      companyId: companyId.toString(),
      inventoryItemId: inventoryItemId.toString(),
      transitView: 'PHYSICAL_ONLY',
      pageSize: 50,
    });
    expect(physicalOnly.data.every((r) => !r.isVirtualTransit)).toBe(true);

    // Category: TRANSFERS
    const transfersCat = await ledgerService.getLedgerEntries({
      companyId: companyId.toString(),
      inventoryItemId: inventoryItemId.toString(),
      category: 'TRANSFERS',
      pageSize: 50,
    });
    expect(transfersCat.data.length).toBe(5); // 2 dispatch legs + 3 receipt legs (transit OUT, WH2 good IN, WH2 damaged IN)
    const dispatchLeg = transfersCat.data.find((r) => r.id === wh1TransferLedgerEntryId)!;
    expect(dispatchLeg.sourceDocument?.routePath).toMatch(/^\/inventory\/transfers\/\d+$/);
    expect(dispatchLeg.canReverse).toBe(false);
  });

  it('paginates deterministically with composite keyset cursors across backdated timestamps', async () => {
    // Insert two backdated entries with older timestamps than dispatch
    await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: wh1Id.toString(),
      transactionType: 'STOCK_ADJUSTMENT',
      transactionDate: new Date(Date.now() - 120_000).toISOString(),
      idempotencyKey: `idemp-mov-back1-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: wh1Id.toString(),
          stockStatus: 'AVAILABLE',
          quantity: '1.0000',
          direction: 'IN',
        },
      ],
    });

    const collectedIds: string[] = [];
    let cursor: string | undefined = undefined;
    let safety = 0;

    do {
      const page = await ledgerService.getLedgerEntries({
        companyId: companyId.toString(),
        inventoryItemId: inventoryItemId.toString(),
        cursor,
        pageSize: 3,
      });
      for (const row of page.data) {
        collectedIds.push(row.id);
      }
      cursor = page.nextCursor ?? undefined;
      safety++;
    } while (cursor && safety < 20);

    const full = await ledgerService.getLedgerEntries({
      companyId: companyId.toString(),
      inventoryItemId: inventoryItemId.toString(),
      pageSize: 100,
    });

    expect(new Set(collectedIds).size).toBe(collectedIds.length); // Zero duplicates
    expect(collectedIds).toEqual(full.data.map((r) => r.id)); // Exact same full ordered sequence
  });

  it('returns paired transfer legs, carrier metadata, and FR-029 block reason in getLedgerEntryDetail', async () => {
    const detail = await ledgerService.getLedgerEntryDetail(
      transitTransferLedgerEntryId,
      companyId.toString(),
      undefined,
      { canViewCost: true }
    );

    expect(detail.isVirtualTransit).toBe(true);
    expect(detail.canReverse).toBe(false);
    expect(detail.reversalBlockedReason).toContain('011 FR-029');
    expect(detail.siblingEntries.length).toBe(2);
    expect(detail.transferContext).not.toBeNull();
    expect(detail.transferContext?.carrierName).toBe('Nile Logistics');
    expect(detail.transferContext?.vehicleNumber).toBe('CAI-9012');
    expect(detail.transferContext?.trackingNumber).toBe(`TRK-MOV-${suffix}`);
  });

  it('computes accurate KPI summary including active in-transit units', async () => {
    const summary = await ledgerService.getLedgerSummary({
      companyId: companyId.toString(),
      inventoryItemId: inventoryItemId.toString(),
    });

    expect(summary.totalMovements).toBeGreaterThanOrEqual(8);
    expect(summary.transfersCount).toBe(5);
    expect(Number(summary.activeInTransitUnits)).toBeGreaterThanOrEqual(5); // 20 dispatched - 15 received = 5 remaining
    expect(summary.totalInboundValuation).not.toBeNull();
  });

  it('enforces 011 FR-029: blocks direct reversal of TRANSFER_DISPATCH & TRANSFER_RECEIPT, allows STOCK_ADJUSTMENT reversal', async () => {
    await expect(
      postingEngine.reverseTransaction({
        transactionId: dispatchTxId,
        reversalReason: 'Attempt illegal dispatch reversal',
        idempotencyKey: `idemp-rev-dsp-${suffix}`,
      })
    ).rejects.toThrow(/TRANSFER_REVERSAL_FORBIDDEN/);

    await expect(
      postingEngine.reverseTransaction({
        transactionId: receiptTxId,
        reversalReason: 'Attempt illegal receipt reversal',
        idempotencyKey: `idemp-rev-rcv-${suffix}`,
      })
    ).rejects.toThrow(/TRANSFER_REVERSAL_FORBIDDEN/);

    // Reversal of manual adjustment MUST succeed
    const revRes = await postingEngine.reverseTransaction({
      transactionId: adjustmentTxId,
      reversalReason: 'Revert erroneous shelf audit adjustment',
      idempotencyKey: `idemp-rev-adj-${suffix}`,
    });
    expect(revRes.status).toBe('POSTED');
  });

  it('blocks direct manual STOCK_ADJUSTMENT against Virtual Transit Warehouse while allowing INVENTORY_TRANSFER_EXCEPTION adjustments', async () => {
    await expect(
      postingEngine.postTransaction({
        companyId: companyId.toString(),
        warehouseId: transitWhId.toString(),
        transactionType: 'STOCK_ADJUSTMENT',
        referenceType: 'MANUAL',
        idempotencyKey: `idemp-bad-transit-adj-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: transitWhId.toString(),
            stockStatus: 'IN_TRANSIT',
            quantity: '1.0000',
            direction: 'OUT',
          },
        ],
      })
    ).rejects.toThrow(/Virtual Transit Warehouse/);

    // Exception-referenced adjustment against Virtual Transit Warehouse is allowed
    const excAdj = await postingEngine.postTransaction({
      companyId: companyId.toString(),
      warehouseId: transitWhId.toString(),
      transactionType: 'STOCK_ADJUSTMENT',
      referenceType: 'INVENTORY_TRANSFER_EXCEPTION',
      referenceId: `EXC-TEST-${suffix}`,
      idempotencyKey: `idemp-ok-transit-adj-${suffix}`,
      lines: [
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: transitWhId.toString(),
          stockStatus: 'IN_TRANSIT',
          quantity: '1.0000',
          direction: 'OUT',
        },
      ],
    });
    expect(excAdj.status).toBe('POSTED');
  });

  it('enforces ABAC facility scoping with scoped Virtual Transit visibility', async () => {
    // Scoped employee assigned to WH1 sees WH1 physical entries AND Virtual Transit entries for WH1->WH2 transfer,
    // but must NOT see WH3 physical entries
    const scopedList = await ledgerService.getLedgerEntries(
      {
        companyId: companyId.toString(),
        inventoryItemId: inventoryItemId.toString(),
        pageSize: 100,
      },
      scopedEmpWh1Id.toString()
    );

    const visibleIds = new Set(scopedList.data.map((r) => r.id));
    expect(visibleIds.has(wh1TransferLedgerEntryId)).toBe(true);
    expect(visibleIds.has(transitTransferLedgerEntryId)).toBe(true);
    expect(visibleIds.has(wh3PhysicalLedgerEntryId)).toBe(false);

    // Accessing WH3 detail or historical reconstruction must throw FORBIDDEN
    await expect(
      ledgerService.getLedgerEntryDetail(
        wh3PhysicalLedgerEntryId,
        companyId.toString(),
        scopedEmpWh1Id.toString()
      )
    ).rejects.toThrow(/FORBIDDEN/);

    await expect(
      ledgerService.reconstructHistoricalBalance(
        {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: wh3Id.toString(),
          asOfTimestamp: new Date().toISOString(),
        },
        scopedEmpWh1Id.toString()
      )
    ).rejects.toThrow(/FORBIDDEN/);
  });

  it('masks unitCost/totalCost and omits cost CSV columns when canViewCost is false', async () => {
    const maskedList = await ledgerService.getLedgerEntries(
      {
        companyId: companyId.toString(),
        inventoryItemId: inventoryItemId.toString(),
        pageSize: 20,
      },
      undefined,
      { canViewCost: false }
    );
    for (const row of maskedList.data) {
      expect(row.unitCost).toBeNull();
      expect(row.totalCost).toBeNull();
    }

    const maskedSummary = await ledgerService.getLedgerSummary(
      {
        companyId: companyId.toString(),
        inventoryItemId: inventoryItemId.toString(),
      },
      undefined,
      { canViewCost: false }
    );
    expect(maskedSummary.totalInboundValuation).toBeNull();
    expect(maskedSummary.totalOutboundValuation).toBeNull();

    const csvMasked = await ledgerService.exportLedgerCsv(
      {
        companyId: companyId.toString(),
        inventoryItemId: inventoryItemId.toString(),
      },
      undefined,
      { canViewCost: false }
    );
    const headerLineMasked = csvMasked.csvContent.split('\r\n')[0];
    expect(headerLineMasked).not.toContain('Unit Cost');
    expect(headerLineMasked).not.toContain('Total Cost');

    const csvWithCost = await ledgerService.exportLedgerCsv(
      {
        companyId: companyId.toString(),
        inventoryItemId: inventoryItemId.toString(),
      },
      undefined,
      { canViewCost: true }
    );
    const headerLineWithCost = csvWithCost.csvContent.split('\r\n')[0];
    expect(headerLineWithCost).toContain('Unit Cost');
    expect(headerLineWithCost).toContain('Total Cost');
  });
});
