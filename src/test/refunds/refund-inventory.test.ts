/**
 * Return Receiving, Quality Inspection, Multi-Disposition Stock Splitting,
 * PurchaseReturn Linking & Duplicate Movement Guard Tests (T046)
 */

import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service'
import { PurchaseReceiveService } from '@/modules/purchasing/services/purchase-receive.service'
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service'
import { refundService } from '@/modules/refunds/services/refund.service'
import { refundApprovalService } from '@/modules/refunds/services/refund-approval.service'
import { refundInspectionService } from '@/modules/refunds/services/refund-inspection.service'
import { refundInventoryService } from '@/modules/refunds/services/refund-inventory.service'
import { RefundConflictError } from '@/modules/refunds/services/refund.service'

describe('Refund Inventory Receiving, Inspection & Split Dispositions (US4)', () => {
  const suffix = Date.now().toString().slice(-6)
  const stockEngine = new StockPostingEngine()

  let companyId: bigint
  let branchId: bigint
  let returnWarehouseId: bigint
  let currencyId: number
  let uomId: bigint
  let productId: bigint
  let variantId: bigint
  let inventoryItemId: bigint
  let requesterId: bigint
  let inspectorId: bigint
  let reasonId: bigint
  let salesInvoiceId: bigint
  let salesItemId: bigint
  let purchaseReceiptLineId: bigint

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id
    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow()
    const currency = await prisma.currency.findFirstOrThrow()
    currencyId = currency.id
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } })
    uomId = uom.id
    const cat = await prisma.productCategory.findFirstOrThrow({ where: { companyId } })

    const branch = await prisma.branch.create({
      data: {
        companyId,
        branchTypeId: branchType.id,
        branchCode: `INV-BR-${suffix}`,
        name: `Inventory Refund Branch ${suffix}`,
        isActive: true,
      },
    })
    branchId = branch.id

    const warehouse = await prisma.warehouse.create({
      data: {
        branchId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `INV-WH-${suffix}`,
        name: `Returns Inspection Warehouse ${suffix}`,
      },
    })
    returnWarehouseId = warehouse.id

    const [reqEmp, inspEmp] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `INV-REQ-${suffix}`,
          firstName: 'Return',
          lastName: 'Requester',
          email: `inv.req.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `INV-INSP-${suffix}`,
          firstName: 'Warehouse',
          lastName: 'Officer',
          email: `inv.insp.${suffix}@test.local`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
    ])
    requesterId = reqEmp.id
    inspectorId = inspEmp.id

    const [cashierRole, invRole, mgrRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { key: 'cashier' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'inventory_officer' } }),
      prisma.role.findUniqueOrThrow({ where: { key: 'super_admin' } }),
    ])

    await Promise.all([
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: requesterId,
          roleId: cashierRole.id,
          scopeType: 'BRANCH',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'BRANCH', branchId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: inspectorId,
          roleId: invRole.id,
          scopeType: 'WAREHOUSE',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'WAREHOUSE', branchId, warehouseId: returnWarehouseId }] },
        },
      }),
      prisma.employeeRoleAssignment.create({
        data: {
          employeeId: inspectorId,
          roleId: mgrRole.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
          scopes: { create: [{ scopeType: 'COMPANY' }] },
        },
      }),
    ])

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-RINV-${suffix}`,
        name: `Return Inspection Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-RINV-${suffix}`,
      },
    })
    productId = prod.id
    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        companyId,
        variantCode: `VAR-RINV-${suffix}`,
        variantName: 'Standard',
        sku: `VAR-SKU-RINV-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    variantId = variant.id
    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variant.id,
        inventoryCode: `INVIT-RINV-${suffix}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    inventoryItemId = inv.id

    // Seed initial cost layer via StockPostingEngine so return unit cost exists
    await stockEngine.postTransaction(
      {
        companyId: companyId.toString(),
        warehouseId: returnWarehouseId.toString(),
        transactionType: 'OPENING_BALANCE',
        referenceType: 'REFUND_TEST_SEED',
        referenceId: `SEED-RINV-${suffix}`,
        idempotencyKey: `RINV-SEED-${suffix}`,
        lines: [
          {
            inventoryItemId: inventoryItemId.toString(),
            warehouseId: returnWarehouseId.toString(),
            quantity: '10.0000',
            direction: 'IN',
            stockStatus: 'AVAILABLE',
            unitCost: '15.0000',
          },
        ],
      },
      inspectorId.toString(),
    )

    const reason = await prisma.refundReason.create({
      data: {
        companyId,
        code: `RINV_DEF_${suffix}`,
        nameEn: 'Mixed Condition Return',
        nameAr: 'مرتجع متعدد الحالات',
        requiresPhysicalReturn: true,
        requiresInspection: true,
        isActive: true,
      },
    })
    reasonId = reason.id

    const invoice = await prisma.salesInvoice.create({
      data: {
        companyId,
        branchId,
        warehouseId: returnWarehouseId,
        invoiceNumber: `INV-RINV-${suffix}`,
        invoiceDate: new Date(),
        status: 'POSTED',
        paymentStatus: 'PAID',
        currencyId,
        exchangeRate: '1.000000',
        subtotal: '500.0000',
        discountAmount: '0.0000',
        taxAmount: '0.0000',
        grandTotal: '500.0000',
        paidAmount: '500.0000',
        outstandingAmount: '0.0000',
        cashierEmployeeId: requesterId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId: returnWarehouseId,
              quantity: '6.0000',
              returnedQuantity: '0.0000',
              unitOfMeasureId: uomId,
              unitPrice: '50.0000',
              discountAmount: '0.0000',
              taxAmount: '0.0000',
              lineTotal: '300.0000',
            },
          ],
        },
      },
      include: { lines: true },
    })
    salesInvoiceId = invoice.id
    salesItemId = invoice.lines[0].id

    // Seed supplier + purchase receipt line via purchasing services to verify RETURN_TO_SUPPLIER links PurchaseReturn
    const supplier = await prisma.supplier.create({
      data: {
        companyId,
        code: `SUP-RINV-${suffix}`,
        name: `Refund Test Supplier ${suffix}`,
        status: 'ACTIVE',
        isActive: true,
      },
    })
    const poService = new PurchaseOrderService()
    const receiveService = new PurchaseReceiveService()
    const draftPO = await poService.createPurchaseOrder({
      companyId: companyId.toString(),
      branchId: branchId.toString(),
      warehouseId: returnWarehouseId.toString(),
      supplierId: supplier.id.toString(),
      orderDate: '2026-11-10',
      lines: [
        {
          lineNumber: 1,
          productId: productId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          purchaseUomId: uomId.toString(),
          conversionFactor: '1.000000',
          orderedQuantity: '10.0000',
          unitPrice: '15.0000',
          discountValue: '0.0000',
          taxRatePercent: '0.0000',
          isInspectionRequired: false,
        },
      ],
    })
    await poService.submitPurchaseOrder(draftPO.id)
    const approvedPO = await poService.approvePurchaseOrder(draftPO.id)
    const receipt = await receiveService.createPurchaseReceipt({
      companyId: companyId.toString(),
      purchaseOrderId: approvedPO.id,
      branchId: branchId.toString(),
      warehouseId: returnWarehouseId.toString(),
      supplierId: supplier.id.toString(),
      deliveryNoteNumber: `DN-RINV-${suffix}`,
      receivedDate: '2026-11-10',
      lines: [
        {
          purchaseOrderLineId: approvedPO.lines[0].id,
          lineNumber: 1,
          productId: productId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          receivingUomId: uomId.toString(),
          conversionFactorSnapshot: '1.000000',
          receivedQuantity: '10.0000',
          actualSupplierPriceBase: '15.0000',
          acceptedBaseQuantity: '10.0000',
          damagedStockBaseQuantity: '0.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
        },
      ],
    })
    purchaseReceiptLineId = BigInt(receipt.lines[0].id)
  })

  it('receives, validates serial count, inspects, splits into 3 RESTOCK + 1 QUARANTINE + 1 DAMAGED + 1 RETURN_TO_SUPPLIER, and blocks duplicate movement', async () => {
    const reqActor = { employeeId: requesterId, companyId }
    const inspActor = { employeeId: inspectorId, companyId }

    const created = await refundService.createRefundRequest(reqActor, {
      branchId: branchId.toString(),
      refundType: 'FULL_REFUND',
      refundSource: 'MANAGEMENT',
      salesInvoiceId: salesInvoiceId.toString(),
      reasonId: reasonId.toString(),
      currencyId,
      idempotencyKey: `rinv-create-${suffix}`,
      items: [
        {
          salesItemId: salesItemId.toString(),
          productId: productId.toString(),
          variantId: variantId.toString(),
          inventoryItemId: inventoryItemId.toString(),
          unitId: uomId.toString(),
          quantity: '6.0000',
          reasonId: reasonId.toString(),
        },
      ],
      submitImmediately: true,
    })

    const approved =
      created.status === 'PENDING_APPROVAL'
        ? await refundApprovalService.approveRefund(inspActor, created.id, {
            comments: 'Approved for return inspection',
          })
        : created
    expect(approved.status).toBe('APPROVED')

    const itemId = approved.items[0].id

    // Disposing BEFORE receiving must be rejected
    await expect(
      refundInventoryService.recordDispositions(inspActor, approved.id, {
        dispositions: [
          {
            refundItemId: itemId,
            warehouseId: returnWarehouseId.toString(),
            dispositionType: 'RESTOCK',
            quantity: '1.0000',
          },
        ],
      }),
    ).rejects.toThrow(RefundConflictError)

    // Receiving with mismatched serial count fails
    await expect(
      refundInspectionService.receiveItems(inspActor, approved.id, {
        warehouseId: returnWarehouseId.toString(),
        items: [
          {
            refundItemId: itemId,
            receivedQuantity: '6.0000',
            serialNumbers: ['SN-ONLY-1'],
          },
        ],
      }),
    ).rejects.toThrow(RefundConflictError)

    // Receive all 6 units cleanly with 6 serials
    const received = await refundInspectionService.receiveItems(inspActor, approved.id, {
      warehouseId: returnWarehouseId.toString(),
      items: [
        {
          refundItemId: itemId,
          receivedQuantity: '6.0000',
          serialNumbers: ['SN-1', 'SN-2', 'SN-3', 'SN-4', 'SN-5', 'SN-6'],
        },
      ],
    })
    expect(received.inventoryStatus).toBe('INSPECTION_PENDING')

    // Complete inspection
    const inspected = await refundInspectionService.inspectItems(inspActor, approved.id, {
      warehouseId: returnWarehouseId.toString(),
      inspections: [
        {
          refundItemId: itemId,
          inspectionStatus: 'PARTIAL',
          productCondition: 'DAMAGED',
          inspectedQuantity: '6.0000',
          verifiedSerialNumbers: ['SN-1', 'SN-2', 'SN-3', 'SN-4', 'SN-5', 'SN-6'],
          inspectionNotes: '3 good, 1 quarantine, 1 damaged, 1 supplier defect',
        },
      ],
    })
    expect(inspected.status).toBe('INSPECTED')
    expect(inspected.inventoryStatus).toBe('DISPOSITION_PENDING')

    const balancesBefore = await prisma.stockBalance.findMany({
      where: { companyId, warehouseId: returnWarehouseId, inventoryItemId },
    })
    const availBefore = Number(
      balancesBefore.find((b) => b.stockStatus === 'AVAILABLE')?.quantityOnHand ?? 0,
    )

    // Split across 4 dispositions: 3 RESTOCK, 1 QUARANTINE, 1 DAMAGED, 1 RETURN_TO_SUPPLIER
    const disposed = await refundInventoryService.recordDispositions(inspActor, approved.id, {
      dispositions: [
        {
          refundItemId: itemId,
          warehouseId: returnWarehouseId.toString(),
          dispositionType: 'RESTOCK',
          quantity: '3.0000',
          serialNumbers: ['SN-1', 'SN-2', 'SN-3'],
        },
        {
          refundItemId: itemId,
          warehouseId: returnWarehouseId.toString(),
          dispositionType: 'QUARANTINE',
          quantity: '1.0000',
          serialNumbers: ['SN-4'],
        },
        {
          refundItemId: itemId,
          warehouseId: returnWarehouseId.toString(),
          dispositionType: 'DAMAGED',
          quantity: '1.0000',
          serialNumbers: ['SN-5'],
        },
        {
          refundItemId: itemId,
          warehouseId: returnWarehouseId.toString(),
          dispositionType: 'RETURN_TO_SUPPLIER',
          quantity: '1.0000',
          serialNumbers: ['SN-6'],
          purchaseReceiptLineId: purchaseReceiptLineId.toString(),
        },
      ],
    })

    expect(disposed.inventoryStatus).toBe('PROCESSED')

    // Verify stock_balances updated exclusively via Inventory Ledger with exact bucket separation
    const balancesAfter = await prisma.stockBalance.findMany({
      where: { companyId, warehouseId: returnWarehouseId, inventoryItemId },
    })
    const availAfter = Number(
      balancesAfter.find((b) => b.stockStatus === 'AVAILABLE')?.quantityOnHand ?? 0,
    )
    const quarAfter = Number(
      balancesAfter.find((b) => b.stockStatus === 'QUARANTINED')?.quantityOnHand ?? 0,
    )
    const dmgAfter = Number(
      balancesAfter.find((b) => b.stockStatus === 'DAMAGED')?.quantityOnHand ?? 0,
    )
    const blkAfter = Number(
      balancesAfter.find((b) => b.stockStatus === 'BLOCKED')?.quantityOnHand ?? 0,
    )

    expect(availAfter - availBefore).toBeCloseTo(3, 4)
    expect(quarAfter).toBeCloseTo(1, 4)
    expect(dmgAfter).toBeCloseTo(1, 4)
    expect(blkAfter).toBeCloseTo(1, 4)

    // Verify all 4 dispositions have distinct non-null inventory_movement_id AND RETURN_TO_SUPPLIER has purchaseReturnId
    const dispRows = await prisma.refundItemDisposition.findMany({
      where: { refundId: BigInt(approved.id) },
    })
    expect(dispRows).toHaveLength(4)
    expect(dispRows.every((d) => d.inventoryMovementId !== null)).toBe(true)
    const rtsRow = dispRows.find((d) => d.dispositionType === 'RETURN_TO_SUPPLIER')
    expect(rtsRow?.purchaseReturnId).not.toBeNull()

    // Duplicate posting guard rejects over-disposition & already-posted disposition
    await expect(
      refundInventoryService.assertDispositionNotPosted(dispRows[0].id),
    ).rejects.toThrow(RefundConflictError)

    await expect(
      refundInventoryService.recordDispositions(inspActor, approved.id, {
        dispositions: [
          {
            refundItemId: itemId,
            warehouseId: returnWarehouseId.toString(),
            dispositionType: 'RESTOCK',
            quantity: '1.0000',
          },
        ],
      }),
    ).rejects.toThrow(RefundConflictError)
  })
})
