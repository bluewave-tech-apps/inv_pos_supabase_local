/**
 * Purchase Receiving Business Logic Service
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/services/purchase-receive.service
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { PurchaseOrderService } from './purchase-order.service';
import { SupplierPricingService } from './supplier-pricing.service';
import type {
  CreatePurchaseReceiptRequest,
  PurchaseReceiptDTO,
  PurchaseReceiptLineDTO,
  PurchaseReceiptFilter,
  PostPurchaseReceiptRequest,
  PostPurchaseReceiptResultDTO,
  PurchaseReceiptStatus,
  QualityInspectionStatus,
} from '../types/purchasing.types';
import {
  CreatePurchaseReceiptRequestSchema,
  PostPurchaseReceiptRequestSchema,
} from '../schemas/purchase-receipt.schema';
import { calculateBaseQuantity } from '../utils/purchasing-calculations';

export class PurchaseReceiveService {
  private stockPostingEngine = new StockPostingEngine();
  private poService = new PurchaseOrderService();
  private pricingService = new SupplierPricingService();

  /**
   * Universal precision Base UOM conversion calculator
   */
  static calculateBaseQuantity(input: {
    receivedQuantity: string;
    conversionFactorSnapshot: string;
  }): string {
    return calculateBaseQuantity(input);
  }

  /**
   * Validate tracking items (Batches & Serial Numbers) for a receipt line
   */
  static validateTrackingItems(
    items: Array<{
      inventoryItemId: string;
      trackingType: 'BATCH' | 'SERIAL';
      serialNumber?: string;
      batchNumber?: string;
      manufactureDate?: string;
      expiryDate?: string;
      quantity?: string;
    }>,
    receivedQuantity: string
  ): void {
    if (!items || items.length === 0) return;

    let sum = new Decimal(0);
    const seenSerials = new Set<string>();
    const today = new Date().toISOString().split('T')[0];

    for (const item of items) {
      const qty = new Decimal(item.quantity || '1.0000');
      sum = sum.plus(qty);

      if (item.trackingType === 'SERIAL') {
        if (!item.serialNumber || !item.serialNumber.trim()) {
          throw new Error('Serial number is required for serial-tracked items.');
        }
        if (!qty.equals(1)) {
          throw new Error(`Serial quantity must be exactly 1.0000 for serial ${item.serialNumber}.`);
        }
        const sn = item.serialNumber.trim().toUpperCase();
        if (seenSerials.has(sn)) {
          throw new Error(`Duplicate serial number ${item.serialNumber} detected in receipt line.`);
        }
        seenSerials.add(sn);
      } else if (item.trackingType === 'BATCH') {
        if (!item.batchNumber || !item.batchNumber.trim()) {
          throw new Error('Batch number is required for batch-tracked items.');
        }
        if (item.expiryDate) {
          if (item.expiryDate < today) {
            throw new Error(`Batch ${item.batchNumber} has expired expiry date (${item.expiryDate}).`);
          }
          if (item.manufactureDate && item.expiryDate < item.manufactureDate) {
            throw new Error(`Batch ${item.batchNumber} expiry date must be after manufacture date.`);
          }
        }
      }
    }

    const expectedQty = new Decimal(receivedQuantity);
    if (!sum.equals(expectedQty)) {
      throw new Error(
        `Tracking items total quantity (${sum.toFixed(4)}) must match received line quantity (${expectedQty.toFixed(4)}).`
      );
    }
  }

  /**
   * Generate sequential Receipt Number (GRN) based on company settings
   */
  async generateReceiptNumber(companyId: bigint): Promise<string> {
    const settings = await prisma.purchasingSettings.findUnique({
      where: { companyId },
    });
    const prefix = settings?.receiptNumberPrefix || 'GRN';
    const timestamp = Date.now().toString().slice(-6);
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const count = await prisma.purchaseReceipt.count({ where: { companyId } });
    return `${prefix}-${new Date().getFullYear()}${(new Date().getMonth() + 1).toString().padStart(2, '0')}-${(count + 1).toString().padStart(4, '0')}-${timestamp}${rand}`;
  }

  /**
   * Look up remaining PO line quantities in Base UOM for receiving dock
   */
  async getPOLineBalances(purchaseOrderId: string): Promise<
    Array<{
      id: string;
      lineNumber: number;
      productId: string;
      productName: string;
      sku: string;
      variantId?: string | null;
      inventoryItemId?: string | null;
      purchaseUomId: string;
      purchaseUomName: string;
      conversionFactor: string;
      orderedQuantity: string;
      orderedBaseQuantity: string;
      receivedBaseQuantity: string;
      remainingBaseQuantity: string;
      unitPrice: string;
      poUnitPriceBase: string;
      isInspectionRequired: boolean;
    }>
  > {
    const lines = await prisma.purchaseOrderLine.findMany({
      where: { purchaseOrderId: BigInt(purchaseOrderId) },
      include: {
        product: true,
        variant: true,
        purchaseUom: true,
      },
      orderBy: { lineNumber: 'asc' },
    });

    return lines.map((l) => {
      const factor = new Decimal(l.conversionFactor.toString());
      const poUnitPriceBase = factor.isZero()
        ? new Decimal(l.unitPrice.toString())
        : new Decimal(l.unitPrice.toString()).dividedBy(factor);

      return {
        id: l.id.toString(),
        lineNumber: l.lineNumber,
        productId: l.productId.toString(),
        productName: l.product.name,
        sku: l.variant?.sku || l.product.primarySku,
        variantId: l.variantId ? l.variantId.toString() : null,
        inventoryItemId: l.inventoryItemId ? l.inventoryItemId.toString() : null,
        purchaseUomId: l.purchaseUomId.toString(),
        purchaseUomName: l.purchaseUom.name,
        conversionFactor: factor.toFixed(6),
        orderedQuantity: new Decimal(l.orderedQuantity.toString()).toFixed(4),
        orderedBaseQuantity: new Decimal(l.orderedBaseQuantity.toString()).toFixed(4),
        receivedBaseQuantity: new Decimal(l.receivedBaseQuantity.toString()).toFixed(4),
        remainingBaseQuantity: new Decimal(l.remainingBaseQuantity.toString()).toFixed(4),
        unitPrice: new Decimal(l.unitPrice.toString()).toFixed(4),
        poUnitPriceBase: poUnitPriceBase.toFixed(4),
        isInspectionRequired: l.isInspectionRequired,
      };
    });
  }

  /**
   * Create a new draft Goods Receipt against an approved PO
   */
  async createPurchaseReceipt(
    request: CreatePurchaseReceiptRequest,
    actorEmployeeId?: string
  ): Promise<PurchaseReceiptDTO> {
    const validated = CreatePurchaseReceiptRequestSchema.parse(request);

    const companyId = BigInt(validated.companyId);
    const poId = BigInt(validated.purchaseOrderId);
    const branchId = BigInt(validated.branchId);
    const warehouseId = BigInt(validated.warehouseId);
    const supplierId = BigInt(validated.supplierId);
    const actorId = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    // 1. Verify Parent Purchase Order status and single-warehouse match
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: poId },
      include: { lines: true },
    });

    if (!po) {
      throw new Error('Purchase Order not found.');
    }

    if (po.status !== 'APPROVED' && po.status !== 'PARTIALLY_RECEIVED') {
      throw new Error(
        `Only APPROVED or PARTIALLY_RECEIVED purchase orders can receive goods. Current status: ${po.status}`
      );
    }

    if (po.warehouseId !== warehouseId || po.branchId !== branchId) {
      throw new Error('Receiving warehouse and branch must match the Purchase Order.');
    }

    // Verify supplier is not BLOCKED from dock receiving
    const supplier = await prisma.supplier.findUnique({
      where: { id: supplierId },
      select: { status: true },
    });
    if (supplier?.status === 'BLOCKED') {
      throw new Error('Supplier is BLOCKED. Dock receiving for this vendor is strictly prohibited.');
    }

    // 2. Fetch Company Purchasing Settings for Over-receiving policy
    const settings = await prisma.purchasingSettings.findUnique({
      where: { companyId },
    });
    const overReceivingPolicy = settings?.overReceivingPolicy || 'STRICT_PROHIBIT';
    const tolerancePercent = new Decimal(settings?.overReceivingTolerancePercent?.toString() || '0');

    // 3. Process & Validate Lines
    const calculatedLines = validated.lines.map((line, idx) => {
      const poLine = po.lines.find((l) => l.id.toString() === line.purchaseOrderLineId);
      if (!poLine) {
        throw new Error(`PO Line ID ${line.purchaseOrderLineId} does not belong to this Purchase Order.`);
      }

      const factor = new Decimal(line.conversionFactorSnapshot || '1.000000');
      const receivedBase = new Decimal(line.receivedQuantity).times(factor);

      // Over-receiving validation
      const remainingBase = new Decimal(poLine.remainingBaseQuantity.toString());
      if (overReceivingPolicy === 'STRICT_PROHIBIT') {
        if (receivedBase.greaterThan(remainingBase)) {
          throw new Error(
            `Line ${idx + 1}: Received base quantity (${receivedBase.toFixed(4)}) exceeds remaining balance (${remainingBase.toFixed(4)}) on PO line.`
          );
        }
      } else {
        const allowedMax = remainingBase.times(new Decimal(1).plus(tolerancePercent.dividedBy(100)));
        if (receivedBase.greaterThan(allowedMax)) {
          throw new Error(
            `Line ${idx + 1}: Received base quantity exceeds allowed tolerance limit of ${tolerancePercent.toFixed(2)}%.`
          );
        }
      }

      // PO Unit Price in Base UOM
      const poFactor = new Decimal(poLine.conversionFactor.toString());
      const poUnitPriceBase = poFactor.isZero()
        ? new Decimal(poLine.unitPrice.toString())
        : new Decimal(poLine.unitPrice.toString()).dividedBy(poFactor);

      const actualPriceBase = new Decimal(line.actualSupplierPriceBase || poUnitPriceBase.toString());
      const priceVarianceAmount = actualPriceBase.minus(poUnitPriceBase);
      const priceVariancePercent = poUnitPriceBase.isZero()
        ? new Decimal(0)
        : priceVarianceAmount.dividedBy(poUnitPriceBase).times(100);

      // Inspection Classification: 5-way reconciliation (Accepted + DamagedStock + DamagedRejected + Rejected + Quarantine = ReceivedBase)
      const hasExplicitClassification =
        line.acceptedBaseQuantity !== undefined &&
        (Number(line.acceptedBaseQuantity) > 0 ||
          Number(line.damagedStockBaseQuantity || 0) > 0 ||
          Number(line.damagedRejectedBaseQuantity || 0) > 0 ||
          Number(line.rejectedBaseQuantity || 0) > 0 ||
          Number(line.quarantineBaseQuantity || 0) > 0);

      let acceptedBase = new Decimal(line.acceptedBaseQuantity || '0');
      let damagedStockBase = new Decimal(line.damagedStockBaseQuantity || '0');
      let damagedRejectedBase = new Decimal(line.damagedRejectedBaseQuantity || '0');
      let rejectedBase = new Decimal(line.rejectedBaseQuantity || '0');
      let quarantineBase = new Decimal(line.quarantineBaseQuantity || '0');

      if (!hasExplicitClassification) {
        if (poLine.isInspectionRequired) {
          quarantineBase = receivedBase;
          acceptedBase = new Decimal('0.0000');
        } else {
          acceptedBase = receivedBase;
        }
      }

      // Inspection Status initial state
      let inspStatus: QualityInspectionStatus = 'NOT_REQUIRED';
      if (poLine.isInspectionRequired) {
        inspStatus = 'PENDING';
      }

      // Tracking items (Batch/Serial) validation
      if (line.trackingItems && line.trackingItems.length > 0) {
        PurchaseReceiveService.validateTrackingItems(
          line.trackingItems,
          line.receivedQuantity
        );
      }

      return {
        purchaseOrderLineId: poLine.id,
        lineNumber: idx + 1,
        productId: BigInt(line.productId),
        variantId: line.variantId ? BigInt(line.variantId) : null,
        inventoryItemId: line.inventoryItemId ? BigInt(line.inventoryItemId) : poLine.inventoryItemId,
        receivingUomId: BigInt(line.receivingUomId),
        conversionFactorSnapshot: factor,
        receivedQuantity: new Decimal(line.receivedQuantity),
        receivedBaseQuantity: receivedBase,
        acceptedBaseQuantity: acceptedBase,
        damagedStockBaseQuantity: damagedStockBase,
        damagedRejectedBaseQuantity: damagedRejectedBase,
        rejectedBaseQuantity: rejectedBase,
        quarantineBaseQuantity: quarantineBase,
        poUnitPriceBase,
        actualSupplierPriceBase: actualPriceBase,
        priceVarianceAmount,
        priceVariancePercent,
        destinationLocationId: line.destinationLocationId ? BigInt(line.destinationLocationId) : null,
        damagedLocationId: line.damagedLocationId ? BigInt(line.damagedLocationId) : null,
        inspectionStatus: inspStatus,
        notes: line.notes ?? null,
        trackingItems: line.trackingItems ?? [],
      };
    });

    const receiptNumber = await this.generateReceiptNumber(companyId);
    const idempotencyKey = `grn-${companyId}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    const created = await prisma.purchaseReceipt.create({
      data: {
        companyId,
        purchaseOrderId: poId,
        branchId,
        warehouseId,
        supplierId,
        receiptNumber,
        status: 'DRAFT',
        deliveryNoteNumber: validated.deliveryNoteNumber ?? null,
        receivedDate: new Date(validated.receivedDate),
        idempotencyKey,
        notes: validated.notes ?? null,
        receivedByEmployeeId: actorId,
        lines: {
          create: calculatedLines.map((l) => ({
            purchaseOrderLineId: l.purchaseOrderLineId,
            lineNumber: l.lineNumber,
            productId: l.productId,
            variantId: l.variantId,
            inventoryItemId: l.inventoryItemId,
            receivingUomId: l.receivingUomId,
            conversionFactorSnapshot: l.conversionFactorSnapshot,
            receivedQuantity: l.receivedQuantity,
            receivedBaseQuantity: l.receivedBaseQuantity,
            acceptedBaseQuantity: l.acceptedBaseQuantity,
            damagedStockBaseQuantity: l.damagedStockBaseQuantity,
            damagedRejectedBaseQuantity: l.damagedRejectedBaseQuantity,
            rejectedBaseQuantity: l.rejectedBaseQuantity,
            quarantineBaseQuantity: l.quarantineBaseQuantity,
            poUnitPriceBase: l.poUnitPriceBase,
            actualSupplierPriceBase: l.actualSupplierPriceBase,
            priceVarianceAmount: l.priceVarianceAmount,
            priceVariancePercent: l.priceVariancePercent,
            destinationLocationId: l.destinationLocationId,
            damagedLocationId: l.damagedLocationId,
            inspectionStatus: l.inspectionStatus,
            notes: l.notes,
            trackingItems: {
              create: l.trackingItems.map((ti) => ({
                inventoryItemId: BigInt(ti.inventoryItemId),
                trackingType: ti.trackingType,
                serialNumber: ti.serialNumber ?? null,
                batchNumber: ti.batchNumber ?? null,
                manufactureDate: ti.manufactureDate ? new Date(ti.manufactureDate) : null,
                expiryDate: ti.expiryDate ? new Date(ti.expiryDate) : null,
                quantity: new Decimal(ti.quantity || '1.0000'),
                locationId: ti.locationId ? BigInt(ti.locationId) : null,
              })),
            },
          })),
        },
      },
      include: {
        branch: true,
        warehouse: true,
        supplier: true,
        purchaseOrder: true,
        receivedByEmployee: true,
        postedByEmployee: true,
        lines: {
          include: {
            product: true,
            variant: true,
            receivingUom: true,
            trackingItems: true,
          },
          orderBy: { lineNumber: 'asc' },
        },
      },
    });

    return this.mapToDTO(created);
  }

  /**
   * Get single Purchase Receipt by ID
   */
  async getPurchaseReceiptById(id: string): Promise<PurchaseReceiptDTO | null> {
    const receipt = await prisma.purchaseReceipt.findUnique({
      where: { id: BigInt(id) },
      include: {
        branch: true,
        warehouse: true,
        supplier: true,
        purchaseOrder: true,
        receivedByEmployee: true,
        postedByEmployee: true,
        lines: {
          include: {
            product: true,
            variant: true,
            receivingUom: true,
            trackingItems: true,
          },
          orderBy: { lineNumber: 'asc' },
        },
      },
    });

    if (!receipt) return null;
    return this.mapToDTO(receipt);
  }

  /**
   * List Purchase Receipts with filters
   */
  async listPurchaseReceipts(filter: PurchaseReceiptFilter): Promise<{
    items: PurchaseReceiptDTO[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const where: any = {};
    if (filter.companyId) where.companyId = BigInt(filter.companyId);
    if (filter.purchaseOrderId) where.purchaseOrderId = BigInt(filter.purchaseOrderId);
    if (filter.branchId) where.branchId = BigInt(filter.branchId);
    if (filter.warehouseId) where.warehouseId = BigInt(filter.warehouseId);
    if (filter.supplierId) where.supplierId = BigInt(filter.supplierId);
    if (filter.status) where.status = filter.status;
    if (filter.search) {
      where.OR = [
        { receiptNumber: { contains: filter.search, mode: 'insensitive' } },
        { deliveryNoteNumber: { contains: filter.search, mode: 'insensitive' } },
        { supplier: { name: { contains: filter.search, mode: 'insensitive' } } },
        { purchaseOrder: { poNumber: { contains: filter.search, mode: 'insensitive' } } },
      ];
    }
    if (filter.startDate || filter.endDate) {
      where.receivedDate = {};
      if (filter.startDate) where.receivedDate.gte = new Date(filter.startDate);
      if (filter.endDate) where.receivedDate.lte = new Date(filter.endDate);
    }

    const page = filter.page || 1;
    const pageSize = filter.pageSize || 20;

    const [total, rows] = await Promise.all([
      prisma.purchaseReceipt.count({ where }),
      prisma.purchaseReceipt.findMany({
        where,
        include: {
          branch: true,
          warehouse: true,
          supplier: true,
          purchaseOrder: true,
          receivedByEmployee: true,
          postedByEmployee: true,
          lines: {
            include: {
              product: true,
              variant: true,
              receivingUom: true,
              trackingItems: true,
            },
            orderBy: { lineNumber: 'asc' },
          },
        },
        orderBy: { receivedDate: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map((r) => this.mapToDTO(r)),
      total,
      page,
      pageSize,
    };
  }

  /**
   * Post Goods Receipt atomically into inventory via StockPostingEngine (US5)
   */
  async postPurchaseReceipt(
    request: PostPurchaseReceiptRequest,
    actorEmployeeId?: string
  ): Promise<PostPurchaseReceiptResultDTO> {
    const validated = PostPurchaseReceiptRequestSchema.parse(request);
    const receiptId = BigInt(validated.purchaseReceiptId);

    // 1. Fetch receipt with lines & tracking items
    const receipt = await prisma.purchaseReceipt.findUnique({
      where: { id: receiptId },
      include: {
        lines: {
          include: {
            purchaseOrderLine: true,
            trackingItems: true,
            product: true,
          },
          orderBy: { lineNumber: 'asc' },
        },
        purchaseOrder: true,
      },
    });

    if (!receipt) throw new Error('Purchase Receipt not found.');
    if (receipt.status === 'POSTED') {
      throw new Error(`Purchase Receipt is already POSTED.`);
    }

    // 2. Verification: Verify all lines requiring inspection are completed and reconciled
    for (const line of receipt.lines) {
      if (line.inspectionStatus === 'PENDING') {
        throw new Error(
          `Line ${line.lineNumber} requires Quality Inspection before posting. Current inspection status: PENDING.`
        );
      }

      // Check mathematical reconciliation: Received = Accepted + DamagedStock + DamagedRejected + Rejected + Quarantine
      const sum = new Decimal(line.acceptedBaseQuantity.toString())
        .plus(line.damagedStockBaseQuantity.toString())
        .plus(line.damagedRejectedBaseQuantity.toString())
        .plus(line.rejectedBaseQuantity.toString())
        .plus(line.quarantineBaseQuantity.toString());

      const receivedBase = new Decimal(line.receivedBaseQuantity.toString());
      if (!sum.equals(receivedBase)) {
        throw new Error(
          `Line ${line.lineNumber} quantity classification (${sum.toFixed(4)}) does not reconcile with received base quantity (${receivedBase.toFixed(4)}).`
        );
      }
    }

    // 3. Prepare StockPostingEngine transaction lines
    // Accepted -> AVAILABLE status
    // Damaged Stock -> DAMAGED status
    // Quarantine -> QUARANTINE status
    // Rejected & Damaged Rejected -> DO NOT enter warehouse physical inventory
    const postingLines: any[] = [];

    for (const line of receipt.lines) {
      if (!line.inventoryItemId) {
        throw new Error(`Line ${line.lineNumber} is missing InventoryItem association.`);
      }

      const invItemId = line.inventoryItemId.toString();
      const unitCost = line.poUnitPriceBase.toString(); // PO Price used for inventory valuation

      // Accepted units
      const acceptedQty = new Decimal(line.acceptedBaseQuantity.toString());
      if (acceptedQty.greaterThan(0)) {
        postingLines.push({
          inventoryItemId: invItemId,
          warehouseId: receipt.warehouseId.toString(),
          locationId: line.destinationLocationId ? line.destinationLocationId.toString() : null,
          stockStatus: 'AVAILABLE',
          quantity: acceptedQty.toFixed(4),
          direction: 'IN',
          unitCost,
          notes: `Receipt ${receipt.receiptNumber} - Accepted Stock`,
        });
      }

      // Damaged Stock units (stored in damaged location)
      const damagedStockQty = new Decimal(line.damagedStockBaseQuantity.toString());
      if (damagedStockQty.greaterThan(0)) {
        postingLines.push({
          inventoryItemId: invItemId,
          warehouseId: receipt.warehouseId.toString(),
          locationId: line.damagedLocationId ? line.damagedLocationId.toString() : null,
          stockStatus: 'DAMAGED',
          quantity: damagedStockQty.toFixed(4),
          direction: 'IN',
          unitCost,
          notes: `Receipt ${receipt.receiptNumber} - Damaged Stock`,
        });
      }

      // Quarantine units
      const quarantineQty = new Decimal(line.quarantineBaseQuantity.toString());
      if (quarantineQty.greaterThan(0)) {
        postingLines.push({
          inventoryItemId: invItemId,
          warehouseId: receipt.warehouseId.toString(),
          locationId: line.destinationLocationId ? line.destinationLocationId.toString() : null,
          stockStatus: 'QUARANTINE',
          quantity: quarantineQty.toFixed(4),
          direction: 'IN',
          unitCost,
          notes: `Receipt ${receipt.receiptNumber} - Quarantine Hold`,
        });
      }
    }

    // 4. Post via centralized StockPostingEngine inside ACID transaction
    const postResult = await this.stockPostingEngine.postTransaction(
      {
        companyId: receipt.companyId.toString(),
        warehouseId: receipt.warehouseId.toString(),
        transactionType: 'PURCHASE_RECEIPT',
        transactionDate: receipt.receivedDate.toISOString(),
        referenceType: 'PURCHASE_RECEIPT',
        referenceId: receipt.id.toString(),
        notes: `Posted goods receipt ${receipt.receiptNumber} for PO ${receipt.purchaseOrder.poNumber}`,
        idempotencyKey: validated.idempotencyKey,
        lines: postingLines,
      },
      actorEmployeeId
    );

    // 5. Update Receipt status to POSTED & update PO line fulfillments inside a database transaction
    const actorId = actorEmployeeId ? BigInt(actorEmployeeId) : null;
    const postedAt = new Date();

    const parentPOStatus = await prisma.$transaction(async (tx) => {
      // 5a. Mark receipt as POSTED
      await tx.purchaseReceipt.update({
        where: { id: receipt.id },
        data: {
          status: 'POSTED',
          inventoryTransactionId: BigInt(postResult.transactionId),
          postedByEmployeeId: actorId,
          postedAt,
        },
      });

      // 5b. Update PO lines received and remaining base quantities
      for (const line of receipt.lines) {
        const receivedBase = new Decimal(line.receivedBaseQuantity.toString());
        await tx.purchaseOrderLine.update({
          where: { id: line.purchaseOrderLineId },
          data: {
            receivedBaseQuantity: { increment: receivedBase },
            remainingBaseQuantity: { decrement: receivedBase },
          },
        });
      }

      // 5c. Recalculate parent PO fulfillment status
      return await this.poService.recalculateFulfillmentStatus(receipt.purchaseOrderId, tx);
    });

    // 6. Record Price Variances if actual delivery price differed from PO price (US6)
    for (const line of receipt.lines) {
      const priceVariance = new Decimal(line.priceVarianceAmount.toString());
      if (!priceVariance.isZero()) {
        await this.pricingService.recordPriceVariance({
          companyId: receipt.companyId.toString(),
          supplierId: receipt.supplierId.toString(),
          productId: line.productId.toString(),
          variantId: line.variantId ? line.variantId.toString() : null,
          purchaseOrderLineId: line.purchaseOrderLineId.toString(),
          purchaseReceiptLineId: line.id.toString(),
          poPriceBase: new Decimal(line.poUnitPriceBase.toString()).toFixed(4),
          actualPriceBase: new Decimal(line.actualSupplierPriceBase.toString()).toFixed(4),
          receivedBaseQuantity: new Decimal(line.receivedBaseQuantity.toString()).toFixed(4),
          employeeId: actorEmployeeId,
        });
      }
    }

    return {
      success: true,
      purchaseReceiptId: receipt.id.toString(),
      receiptNumber: receipt.receiptNumber,
      inventoryTransactionId: postResult.transactionId,
      inventoryTransactionNumber: postResult.transactionNumber,
      status: 'POSTED',
      postedAt: postedAt.toISOString(),
      parentPurchaseOrderStatus: parentPOStatus,
      affectedBalancesCount: postResult.affectedBalancesCount,
      ledgerEntriesCount: postResult.ledgerEntriesCount,
      ledgerEntryIds: postResult.ledgerEntryIds,
    };
  }

  /**
   * Helper: Map Prisma Receipt to DTO
   */
  private mapToDTO(r: any): PurchaseReceiptDTO {
    return {
      id: r.id.toString(),
      companyId: r.companyId.toString(),
      purchaseOrderId: r.purchaseOrderId.toString(),
      poNumber: r.purchaseOrder?.poNumber ?? '',
      branchId: r.branchId.toString(),
      branchName: r.branch?.name ?? '',
      warehouseId: r.warehouseId.toString(),
      warehouseName: r.warehouse?.name ?? '',
      supplierId: r.supplierId.toString(),
      supplierName: r.supplier?.name ?? '',
      supplierCode: r.supplier?.code ?? '',
      receiptNumber: r.receiptNumber,
      status: r.status as PurchaseReceiptStatus,
      deliveryNoteNumber: r.deliveryNoteNumber ?? null,
      receivedDate: r.receivedDate.toISOString().split('T')[0],
      idempotencyKey: r.idempotencyKey ?? '',
      inventoryTransactionId: r.inventoryTransactionId ? r.inventoryTransactionId.toString() : null,
      receivedByEmployeeId: r.receivedByEmployeeId ? r.receivedByEmployeeId.toString() : null,
      receivedByName: r.receivedByEmployee
        ? `${r.receivedByEmployee.firstName} ${r.receivedByEmployee.lastName}`
        : null,
      postedByEmployeeId: r.postedByEmployeeId ? r.postedByEmployeeId.toString() : null,
      postedByName: r.postedByEmployee
        ? `${r.postedByEmployee.firstName} ${r.postedByEmployee.lastName}`
        : null,
      postedAt: r.postedAt ? r.postedAt.toISOString() : null,
      notes: r.notes ?? null,
      lines: (r.lines || []).map((l: any): PurchaseReceiptLineDTO => ({
        id: l.id.toString(),
        purchaseReceiptId: l.purchaseReceiptId.toString(),
        purchaseOrderLineId: l.purchaseOrderLineId.toString(),
        lineNumber: l.lineNumber,
        productId: l.productId.toString(),
        productName: l.product?.name ?? '',
        sku: l.variant?.sku || l.product?.primarySku || '',
        variantId: l.variantId ? l.variantId.toString() : null,
        variantName: l.variant?.variantName ?? null,
        inventoryItemId: l.inventoryItemId ? l.inventoryItemId.toString() : null,
        receivingUomId: l.receivingUomId.toString(),
        receivingUomName: l.receivingUom?.name ?? '',
        conversionFactorSnapshot: new Decimal(l.conversionFactorSnapshot.toString()).toFixed(6),
        receivedQuantity: new Decimal(l.receivedQuantity.toString()).toFixed(4),
        receivedBaseQuantity: new Decimal(l.receivedBaseQuantity.toString()).toFixed(4),
        acceptedBaseQuantity: new Decimal(l.acceptedBaseQuantity.toString()).toFixed(4),
        damagedStockBaseQuantity: new Decimal(l.damagedStockBaseQuantity.toString()).toFixed(4),
        damagedRejectedBaseQuantity: new Decimal(l.damagedRejectedBaseQuantity.toString()).toFixed(4),
        rejectedBaseQuantity: new Decimal(l.rejectedBaseQuantity.toString()).toFixed(4),
        quarantineBaseQuantity: new Decimal(l.quarantineBaseQuantity.toString()).toFixed(4),
        reversedBaseQuantity: new Decimal(l.reversedBaseQuantity.toString()).toFixed(4),
        poUnitPriceBase: new Decimal(l.poUnitPriceBase.toString()).toFixed(4),
        actualSupplierPriceBase: new Decimal(l.actualSupplierPriceBase.toString()).toFixed(4),
        priceVarianceAmount: new Decimal(l.priceVarianceAmount.toString()).toFixed(4),
        priceVariancePercent: new Decimal(l.priceVariancePercent.toString()).toFixed(2),
        destinationLocationId: l.destinationLocationId ? l.destinationLocationId.toString() : null,
        damagedLocationId: l.damagedLocationId ? l.damagedLocationId.toString() : null,
        inspectionStatus: l.inspectionStatus as QualityInspectionStatus,
        notes: l.notes ?? null,
        trackingItems: (l.trackingItems || []).map((ti: any) => ({
          inventoryItemId: ti.inventoryItemId.toString(),
          trackingType: ti.trackingType,
          serialNumber: ti.serialNumber ?? undefined,
          batchNumber: ti.batchNumber ?? undefined,
          manufactureDate: ti.manufactureDate ? ti.manufactureDate.toISOString().split('T')[0] : undefined,
          expiryDate: ti.expiryDate ? ti.expiryDate.toISOString().split('T')[0] : undefined,
          quantity: new Decimal(ti.quantity.toString()).toFixed(4),
          locationId: ti.locationId ? ti.locationId.toString() : undefined,
        })),
      })),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}
