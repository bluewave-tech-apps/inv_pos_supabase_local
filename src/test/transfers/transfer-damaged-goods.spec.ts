/**
 * Vitest Integration Suite: US8 - Damaged Goods Segregation & Quarantine Routing
 * Feature: 011-inventory-transfers (T057)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { transferSettingsService } from '@/modules/transfers/services/transfer-settings.service';
import { transferRequestService } from '@/modules/transfers/services/transfer-request.service';
import { transferApprovalService } from '@/modules/transfers/services/transfer-approval.service';
import { transferDispatchService } from '@/modules/transfers/services/transfer-dispatch.service';
import { transferReceivingService } from '@/modules/transfers/services/transfer-receiving.service';

describe('US8: Damaged Goods Segregation & Quarantine Routing', () => {
  const stockEngine = new StockPostingEngine();
  const suffix = `${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;

  let companyId: bigint;
  let branchId: bigint;
  let sourceWarehouseId: bigint;
  let destWarehouseId: bigint;
  let transitWarehouseId: bigint;
  let requesterEmployeeId: bigint;
  let approverEmployeeId: bigint;
  let dispatcherEmployeeId: bigint;
  let receiverEmployeeId: bigint;
  let inventoryItemId: bigint;
  let uomId: bigint;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
      include: { warehouses: true },
    });
    branchId = branch.id;
    const baseWh = branch.warehouses[0];

    const settings = await transferSettingsService.getOrCreateSettings(companyId);
    transitWarehouseId = BigInt(settings.transitWarehouseId);

    const srcWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US8-SRC-${suffix}`,
        name: `US8 Source Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    sourceWarehouseId = srcWh.id;

    const dstWh = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseCode: `WH-US8-DST-${suffix}`,
        name: `US8 Destination Warehouse ${suffix}`,
        warehouseTypeId: baseWh.warehouseTypeId,
        warehouseStatusId: baseWh.warehouseStatusId,
      },
    });
    destWarehouseId = dstWh.id;

    const createEmp = async (roleTag: string) => {
      const emp = await prisma.employee.create({
        data: {
          employeeNumber: `EMP-US8-${roleTag}-${suffix}`,
          firstName: `US8-${roleTag}`,
          lastName: 'Tester',
          email: `us8-${roleTag.toLowerCase()}-${suffix}@example.com`,
          status: 'ACTIVE',
          primaryBranchId: branchId,
        },
      });
      return emp.id;
    };

    requesterEmployeeId = await createEmp('REQ');
    approverEmployeeId = await createEmp('APP');
    dispatcherEmployeeId = await createEmp('DSP');
    receiverEmployeeId = await createEmp('RCV');

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    uomId = uom.id;

    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } });
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-US8-${suffix}`,
        name: `US8 Damaged Goods Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-US8-${suffix}`,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-US8-${suffix}`,
        variantName: 'Fragile Glassware',
        sku: `VSKU-US8-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    });

    const item = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-US8-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    });
    inventoryItemId = item.id;

    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: sourceWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'SEED_US8',
        referenceId: `SEED-US8-${suffix}`,
        idempotencyKey: `SEED-US8-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: sourceWarehouseId.toString(),
            stockStatus: 'AVAILABLE',
            quantity: '50.0000',
            direction: 'IN',
            unitCost: '60.0000',
          },
        ],
      },
      requesterEmployeeId.toString()
    );
  });

  it('requires damage reason and photo evidence, segregates damaged units into QUARANTINE (DAMAGED status), and opens a DAMAGED_GOODS exception', async () => {
    // 1. Create, approve, and dispatch 10 units
    const trf = await transferRequestService.createTransferRequest({
      companyId: companyId.toString(),
      sourceWarehouseId: sourceWarehouseId.toString(),
      destinationWarehouseId: destWarehouseId.toString(),
      priority: 'HIGH',
      submitImmediately: true,
      requestedByEmployeeId: requesterEmployeeId.toString(),
      items: [
        {
          inventoryItemId: inventoryItemId.toString(),
          uomId: uomId.toString(),
          quantityRequested: '10.0000',
        },
      ],
    });

    await transferApprovalService.approveTransfer({
      transferId: trf.id.toString(),
      companyId: companyId.toString(),
      approverEmployeeId: approverEmployeeId.toString(),
      approvalLevel: 1,
    });

    const transferItemId = trf.items[0].id.toString();

    const dsp = await transferDispatchService.postDispatch({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchedByEmployeeId: dispatcherEmployeeId.toString(),
      idempotencyKey: `DSP-US8-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityDispatched: '10.0000',
        },
      ],
    });

    // 2. Reject damaged receipt when damageReason is missing
    await expect(
      transferReceivingService.postReceipt({
        companyId: companyId.toString(),
        transferId: trf.id.toString(),
        dispatchId: dsp.dispatch.id.toString(),
        receivedByEmployeeId: receiverEmployeeId.toString(),
        idempotencyKey: `RCV-NOREASON-US8-${suffix}`,
        lines: [
          {
            transferItemId,
            quantityReceivedGood: '8.0000',
            quantityReceivedDamaged: '2.0000',
            damagePhotoUrls: ['https://storage.local/dmg-1.jpg'],
          },
        ],
      })
    ).rejects.toThrow(/Damage reason is mandatory/i);

    // 3. Reject damaged receipt when damagePhotoUrls is missing (requirePhotoOnDamage = true)
    await expect(
      transferReceivingService.postReceipt({
        companyId: companyId.toString(),
        transferId: trf.id.toString(),
        dispatchId: dsp.dispatch.id.toString(),
        receivedByEmployeeId: receiverEmployeeId.toString(),
        idempotencyKey: `RCV-NOPHOTO-US8-${suffix}`,
        lines: [
          {
            transferItemId,
            quantityReceivedGood: '8.0000',
            quantityReceivedDamaged: '2.0000',
            damageReason: 'Crushed pallet during transit',
          },
        ],
      })
    ).rejects.toThrow(/Photographic evidence/i);

    // 4. Receive 8 good units + 2 damaged units with reason and photo evidence
    const rcvRes = await transferReceivingService.postReceipt({
      companyId: companyId.toString(),
      transferId: trf.id.toString(),
      dispatchId: dsp.dispatch.id.toString(),
      receivedByEmployeeId: receiverEmployeeId.toString(),
      idempotencyKey: `RCV-VALID-US8-${suffix}`,
      lines: [
        {
          transferItemId,
          quantityReceivedGood: '8.0000',
          quantityReceivedDamaged: '2.0000',
          damageReason: 'Crushed pallet during transit',
          damagePhotoUrls: ['https://storage.local/dmg-1.jpg'],
        },
      ],
    });

    // All 10 units were physically received (8 good + 2 damaged), so 0 units remain in transit
    expect(rcvRes.transfer.status).toBe('COMPLETED');
    expect(Number(rcvRes.transfer.items[0].quantityReceivedGood.toString())).toBe(8);
    expect(Number(rcvRes.transfer.items[0].quantityReceivedDamaged.toString())).toBe(2);

    // 5. Verify Virtual Transit Warehouse IN_TRANSIT balance is 0
    const transitBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: transitWarehouseId,
        inventoryItemId,
        stockStatus: 'IN_TRANSIT',
      },
    });
    expect(Number(transitBal.quantityOnHand.toString())).toBe(0);

    // 6. Verify Destination Warehouse AVAILABLE balance is 8
    const availBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: destWarehouseId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(Number(availBal.quantityOnHand.toString())).toBe(8);

    // 7. Verify Destination Warehouse DAMAGED balance is 2 in QUARANTINE location
    const dmgBal = await prisma.stockBalance.findFirstOrThrow({
      where: {
        companyId,
        warehouseId: destWarehouseId,
        inventoryItemId,
        stockStatus: 'DAMAGED',
      },
      include: { location: true },
    });
    expect(Number(dmgBal.quantityOnHand.toString())).toBe(2);
    expect(dmgBal.location?.locationCode).toBe('BIN-QUARANTINE-DMG');

    // 8. Verify DAMAGED_GOODS exception was automatically created
    expect(rcvRes.exceptions.length).toBe(1);
    expect(rcvRes.exceptions[0].category).toBe('DAMAGED_GOODS');
    expect(Number(rcvRes.exceptions[0].quantityDiscrepancy.toString())).toBe(2);
  });
});
