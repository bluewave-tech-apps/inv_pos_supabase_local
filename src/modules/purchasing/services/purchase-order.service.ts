/**
 * Purchase Order Business Logic & Workflow Service
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/services/purchase-order.service
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import type {
  CreatePurchaseOrderRequest,
  PurchaseOrderDTO,
  PurchaseOrderLineDTO,
  PurchaseOrderFilter,
  PurchaseOrderLineCalculationResult,
  PurchaseOrderTotalsCalculationResult,
  RevisePurchaseOrderRequest,
  PurchaseOrderStatus,
} from '../types/purchasing.types';
import { CreatePurchaseOrderRequestSchema } from '../schemas/purchase-order.schema';

export class PurchaseOrderService {
  /**
   * Universal precision calculation of a single PO line's Base UOM quantity, discounts, taxes, and total
   */
  static calculateLineFinancials(input: {
    orderedQuantity: string;
    unitPrice: string;
    conversionFactor?: string;
    discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;
    discountValue?: string;
    taxRatePercent?: string;
  }): PurchaseOrderLineCalculationResult {
    const qty = new Decimal(input.orderedQuantity || '0');
    const price = new Decimal(input.unitPrice || '0');
    const factor = new Decimal(input.conversionFactor || '1.000000');
    const discVal = new Decimal(input.discountValue || '0');
    const taxRate = new Decimal(input.taxRatePercent || '0');

    // 1. Base UOM quantity
    const orderedBaseQuantity = qty.times(factor);

    // 2. Gross Amount
    const grossAmount = qty.times(price);

    // 3. Discount Amount
    let discountAmount = new Decimal(0);
    if (input.discountType === 'PERCENTAGE') {
      discountAmount = grossAmount.times(discVal.dividedBy(100));
    } else if (input.discountType === 'FIXED_AMOUNT') {
      discountAmount = Decimal.min(discVal, grossAmount);
    }

    // 4. Taxable Amount (Gross minus Discount)
    const taxableAmount = grossAmount.minus(discountAmount);

    // 5. Tax Amount (e.g., 14% Egyptian VAT)
    const taxAmount = taxableAmount.times(taxRate.dividedBy(100));

    // 6. Net Line Total
    const lineTotal = taxableAmount.plus(taxAmount);

    return {
      orderedQuantity: qty.toFixed(4),
      orderedBaseQuantity: orderedBaseQuantity.toFixed(4),
      unitPrice: price.toFixed(4),
      conversionFactor: factor.toFixed(6),
      grossAmount: grossAmount.toFixed(4),
      discountAmount: discountAmount.toFixed(4),
      taxableAmount: taxableAmount.toFixed(4),
      taxAmount: taxAmount.toFixed(4),
      lineTotal: lineTotal.toFixed(4),
    };
  }

  /**
   * Aggregate totals across all lines of a purchase order
   */
  static calculateOrderTotals(
    lines: Array<{
      grossAmount: string;
      discountAmount: string;
      taxAmount: string;
      lineTotal: string;
    }>
  ): PurchaseOrderTotalsCalculationResult {
    let subtotal = new Decimal(0);
    let discountAmount = new Decimal(0);
    let taxAmount = new Decimal(0);
    let grandTotal = new Decimal(0);

    for (const line of lines) {
      subtotal = subtotal.plus(line.grossAmount);
      discountAmount = discountAmount.plus(line.discountAmount);
      taxAmount = taxAmount.plus(line.taxAmount);
      grandTotal = grandTotal.plus(line.lineTotal);
    }

    return {
      subtotal: subtotal.toFixed(4),
      discountAmount: discountAmount.toFixed(4),
      taxAmount: taxAmount.toFixed(4),
      grandTotal: grandTotal.toFixed(4),
    };
  }

  /**
   * Generate sequential PO Number based on company settings
   */
  async generatePONumber(companyId: bigint): Promise<string> {
    const settings = await prisma.purchasingSettings.findUnique({
      where: { companyId },
    });
    const prefix = settings?.poNumberPrefix || 'PO';
    const timestamp = Date.now().toString().slice(-6);
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const count = await prisma.purchaseOrder.count({ where: { companyId } });
    return `${prefix}-${new Date().getFullYear()}${(new Date().getMonth() + 1).toString().padStart(2, '0')}-${(count + 1).toString().padStart(4, '0')}-${timestamp}${rand}`;
  }

  /**
   * Create a new draft Purchase Order with single-warehouse validation & financial calculations
   */
  async createPurchaseOrder(
    request: CreatePurchaseOrderRequest,
    actorEmployeeId?: string
  ): Promise<PurchaseOrderDTO> {
    const validated = CreatePurchaseOrderRequestSchema.parse(request);

    const companyId = BigInt(validated.companyId);
    const branchId = BigInt(validated.branchId);
    const warehouseId = BigInt(validated.warehouseId);
    const supplierId = BigInt(validated.supplierId);
    const actorId = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    // Single-Warehouse Integrity Check: Warehouse must belong to the selected Branch
    const warehouse = await prisma.warehouse.findFirst({
      where: {
        id: warehouseId,
        branchId: branchId,
      },
    });

    if (!warehouse) {
      throw new Error('Selected warehouse does not belong to the selected branch.');
    }

    // Verify supplier exists and is active
    const supplier = await prisma.supplier.findFirst({
      where: { id: supplierId, companyId, isActive: true },
    });
    if (!supplier) {
      throw new Error('Selected supplier does not exist or is inactive.');
    }

    // Calculate all line financials
    const calculatedLines = validated.lines.map((line, idx) => {
      const calc = PurchaseOrderService.calculateLineFinancials({
        orderedQuantity: line.orderedQuantity,
        unitPrice: line.unitPrice,
        conversionFactor: line.conversionFactor,
        discountType: line.discountType,
        discountValue: line.discountValue,
        taxRatePercent: line.taxRatePercent,
      });

      return {
        lineNumber: idx + 1,
        productId: BigInt(line.productId),
        variantId: line.variantId ? BigInt(line.variantId) : null,
        inventoryItemId: line.inventoryItemId ? BigInt(line.inventoryItemId) : null,
        purchaseUomId: BigInt(line.purchaseUomId),
        conversionFactor: new Decimal(calc.conversionFactor),
        orderedQuantity: new Decimal(calc.orderedQuantity),
        orderedBaseQuantity: new Decimal(calc.orderedBaseQuantity),
        receivedBaseQuantity: new Decimal('0.0000'),
        remainingBaseQuantity: new Decimal(calc.orderedBaseQuantity),
        unitPrice: new Decimal(calc.unitPrice),
        discountType: line.discountType as any,
        discountValue: new Decimal(line.discountValue || '0'),
        discountAmount: new Decimal(calc.discountAmount),
        taxRatePercent: new Decimal(line.taxRatePercent || '0'),
        taxAmount: new Decimal(calc.taxAmount),
        lineTotal: new Decimal(calc.lineTotal),
        isInspectionRequired: line.isInspectionRequired,
        notes: line.notes ?? null,
        _calc: calc,
      };
    });

    const totals = PurchaseOrderService.calculateOrderTotals(
      calculatedLines.map((l) => l._calc)
    );

    const poNumber = await this.generatePONumber(companyId);

    const created = await prisma.purchaseOrder.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        supplierId,
        poNumber,
        status: 'DRAFT',
        orderDate: new Date(validated.orderDate),
        expectedDeliveryDate: validated.expectedDeliveryDate
          ? new Date(validated.expectedDeliveryDate)
          : null,
        currencyId: validated.currencyId ? parseInt(validated.currencyId, 10) : null,
        exchangeRate: new Decimal(validated.exchangeRate || '1.000000'),
        paymentTerms: validated.paymentTerms ?? supplier.paymentTerms ?? null,
        referenceNumber: validated.referenceNumber ?? null,
        subtotal: new Decimal(totals.subtotal),
        discountAmount: new Decimal(totals.discountAmount),
        taxAmount: new Decimal(totals.taxAmount),
        grandTotal: new Decimal(totals.grandTotal),
        revisionNumber: 1,
        notes: validated.notes ?? null,
        createdByEmployeeId: actorId,
        lines: {
          create: calculatedLines.map((l) => ({
            lineNumber: l.lineNumber,
            productId: l.productId,
            variantId: l.variantId,
            inventoryItemId: l.inventoryItemId,
            purchaseUomId: l.purchaseUomId,
            conversionFactor: l.conversionFactor,
            orderedQuantity: l.orderedQuantity,
            orderedBaseQuantity: l.orderedBaseQuantity,
            receivedBaseQuantity: l.receivedBaseQuantity,
            remainingBaseQuantity: l.remainingBaseQuantity,
            unitPrice: l.unitPrice,
            discountType: l.discountType,
            discountValue: l.discountValue,
            discountAmount: l.discountAmount,
            taxRatePercent: l.taxRatePercent,
            taxAmount: l.taxAmount,
            lineTotal: l.lineTotal,
            isInspectionRequired: l.isInspectionRequired,
            notes: l.notes,
          })),
        },
      },
      include: {
        branch: true,
        warehouse: true,
        supplier: true,
        currency: true,
        createdByEmployee: true,
        approvedByEmployee: true,
        lines: {
          include: {
            product: true,
            variant: true,
            purchaseUom: true,
          },
          orderBy: { lineNumber: 'asc' },
        },
      },
    });

    return this.mapToDTO(created);
  }

  /**
   * Get single Purchase Order by ID
   */
  async getPurchaseOrderById(id: string): Promise<PurchaseOrderDTO | null> {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: BigInt(id) },
      include: {
        branch: true,
        warehouse: true,
        supplier: true,
        currency: true,
        createdByEmployee: true,
        approvedByEmployee: true,
        lines: {
          include: {
            product: true,
            variant: true,
            purchaseUom: true,
          },
          orderBy: { lineNumber: 'asc' },
        },
      },
    });

    if (!po) return null;
    return this.mapToDTO(po);
  }

  /**
   * List Purchase Orders with pagination and filters
   */
  async listPurchaseOrders(filter: PurchaseOrderFilter): Promise<{
    items: PurchaseOrderDTO[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const where: any = {};
    if (filter.companyId) where.companyId = BigInt(filter.companyId);
    if (filter.branchId) where.branchId = BigInt(filter.branchId);
    if (filter.warehouseId) where.warehouseId = BigInt(filter.warehouseId);
    if (filter.supplierId) where.supplierId = BigInt(filter.supplierId);
    if (filter.status) where.status = filter.status;
    if (filter.search) {
      where.OR = [
        { poNumber: { contains: filter.search, mode: 'insensitive' } },
        { referenceNumber: { contains: filter.search, mode: 'insensitive' } },
        { supplier: { name: { contains: filter.search, mode: 'insensitive' } } },
      ];
    }
    if (filter.startDate || filter.endDate) {
      where.orderDate = {};
      if (filter.startDate) where.orderDate.gte = new Date(filter.startDate);
      if (filter.endDate) where.orderDate.lte = new Date(filter.endDate);
    }

    const page = filter.page || 1;
    const pageSize = filter.pageSize || 20;
    const sortBy = filter.sortBy || 'createdAt';
    const sortOrder = filter.sortOrder || 'desc';

    const [total, rows] = await Promise.all([
      prisma.purchaseOrder.count({ where }),
      prisma.purchaseOrder.findMany({
        where,
        include: {
          branch: true,
          warehouse: true,
          supplier: true,
          currency: true,
          createdByEmployee: true,
          approvedByEmployee: true,
          lines: {
            include: {
              product: true,
              variant: true,
              purchaseUom: true,
            },
            orderBy: { lineNumber: 'asc' },
          },
        },
        orderBy: { [sortBy]: sortOrder },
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
   * Helper: Resolve valid employee ID
   */
  private async resolveEmployeeId(
    employeeId?: string | null,
    fallbackId?: bigint | null
  ): Promise<bigint> {
    if (employeeId) return BigInt(employeeId);
    if (fallbackId) return fallbackId;
    const defaultEmp = await prisma.employee.findFirst({ select: { id: true } });
    if (defaultEmp) return defaultEmp.id;
    throw new Error('No employee found to associate with purchase order approval action.');
  }

  /**
   * Submit draft PO to approval workflow (US2)
   */
  async submitPurchaseOrder(
    id: string,
    comments?: string,
    actorEmployeeId?: string
  ): Promise<PurchaseOrderDTO> {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: BigInt(id) },
    });
    if (!po) throw new Error('Purchase Order not found.');
    if (po.status !== 'DRAFT') {
      throw new Error(`Only DRAFT purchase orders can be submitted. Current status: ${po.status}`);
    }

    const approverEmployeeId = await this.resolveEmployeeId(
      actorEmployeeId,
      po.createdByEmployeeId
    );

    const updated = await prisma.purchaseOrder.update({
      where: { id: BigInt(id) },
      data: {
        status: 'PENDING_APPROVAL',
        submittedAt: new Date(),
        approvals: {
          create: {
            stepNumber: 1,
            approverEmployeeId,
            decision: 'SUBMITTED',
            comments: comments ?? 'Submitted for review',
          },
        },
      },
      include: {
        branch: true,
        warehouse: true,
        supplier: true,
        currency: true,
        createdByEmployee: true,
        approvedByEmployee: true,
        lines: {
          include: { product: true, variant: true, purchaseUom: true },
          orderBy: { lineNumber: 'asc' },
        },
      },
    });

    return this.mapToDTO(updated);
  }

  /**
   * Approve Purchase Order (US2)
   */
  async approvePurchaseOrder(
    id: string,
    comments?: string,
    approverEmployeeId?: string
  ): Promise<PurchaseOrderDTO> {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: BigInt(id) },
    });
    if (!po) throw new Error('Purchase Order not found.');
    if (po.status !== 'PENDING_APPROVAL') {
      throw new Error(
        `Only PENDING_APPROVAL purchase orders can be approved. Current status: ${po.status}`
      );
    }

    const approverId = await this.resolveEmployeeId(
      approverEmployeeId,
      po.createdByEmployeeId
    );

    const updated = await prisma.purchaseOrder.update({
      where: { id: BigInt(id) },
      data: {
        status: 'APPROVED',
        approvedAt: new Date(),
        approvedByEmployeeId: approverId,
        approvals: {
          create: {
            stepNumber: 2,
            approverEmployeeId: approverId,
            decision: 'APPROVED',
            comments: comments ?? 'Approved',
          },
        },
      },
      include: {
        branch: true,
        warehouse: true,
        supplier: true,
        currency: true,
        createdByEmployee: true,
        approvedByEmployee: true,
        lines: {
          include: { product: true, variant: true, purchaseUom: true },
          orderBy: { lineNumber: 'asc' },
        },
      },
    });

    return this.mapToDTO(updated);
  }

  /**
   * Reject Purchase Order (US2)
   */
  async rejectPurchaseOrder(
    id: string,
    rejectionReason: string,
    approverEmployeeId?: string
  ): Promise<PurchaseOrderDTO> {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: BigInt(id) },
    });
    if (!po) throw new Error('Purchase Order not found.');
    if (po.status !== 'PENDING_APPROVAL') {
      throw new Error(
        `Only PENDING_APPROVAL purchase orders can be rejected. Current status: ${po.status}`
      );
    }

    const approverId = await this.resolveEmployeeId(
      approverEmployeeId,
      po.createdByEmployeeId
    );

    const updated = await prisma.purchaseOrder.update({
      where: { id: BigInt(id) },
      data: {
        status: 'REJECTED',
        closureReason: rejectionReason,
        approvals: {
          create: {
            stepNumber: 2,
            approverEmployeeId: approverId,
            decision: 'REJECTED',
            comments: rejectionReason,
          },
        },
      },
      include: {
        branch: true,
        warehouse: true,
        supplier: true,
        currency: true,
        createdByEmployee: true,
        approvedByEmployee: true,
        lines: {
          include: { product: true, variant: true, purchaseUom: true },
          orderBy: { lineNumber: 'asc' },
        },
      },
    });

    return this.mapToDTO(updated);
  }

  /**
   * Return Purchase Order for correction (US2)
   */
  async returnForCorrection(
    id: string,
    comments: string,
    approverEmployeeId?: string
  ): Promise<PurchaseOrderDTO> {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: BigInt(id) },
    });
    if (!po) throw new Error('Purchase Order not found.');
    if (po.status !== 'PENDING_APPROVAL') {
      throw new Error(
        `Only PENDING_APPROVAL purchase orders can be returned. Current status: ${po.status}`
      );
    }

    const approverId = await this.resolveEmployeeId(
      approverEmployeeId,
      po.createdByEmployeeId
    );

    const updated = await prisma.purchaseOrder.update({
      where: { id: BigInt(id) },
      data: {
        status: 'DRAFT',
        approvals: {
          create: {
            stepNumber: 2,
            approverEmployeeId: approverId,
            decision: 'RETURNED_FOR_CORRECTION',
            comments,
          },
        },
      },
      include: {
        branch: true,
        warehouse: true,
        supplier: true,
        currency: true,
        createdByEmployee: true,
        approvedByEmployee: true,
        lines: {
          include: { product: true, variant: true, purchaseUom: true },
          orderBy: { lineNumber: 'asc' },
        },
      },
    });

    return this.mapToDTO(updated);
  }

  /**
   * Revise approved PO (US9): Creates snapshot in purchase_order_revisions, increments revision number, and locks receiving
   */
  async revisePurchaseOrder(
    request: RevisePurchaseOrderRequest,
    actorEmployeeId?: string
  ): Promise<PurchaseOrderDTO> {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: BigInt(request.purchaseOrderId) },
      include: { lines: true },
    });
    if (!po) throw new Error('Purchase Order not found.');
    if (po.status !== 'APPROVED' && po.status !== 'PARTIALLY_RECEIVED') {
      throw new Error(
        `Only APPROVED or PARTIALLY_RECEIVED purchase orders can be revised. Current status: ${po.status}`
      );
    }

    // Validate that new ordered quantities do NOT fall below already received base quantities
    for (const newLine of request.lines) {
      if (newLine.id) {
        const existingLine = po.lines.find((l) => l.id.toString() === newLine.id);
        if (existingLine) {
          const factor = new Decimal(newLine.conversionFactor || '1');
          const newOrderedBase = new Decimal(newLine.orderedQuantity).times(factor);
          if (newOrderedBase.lessThan(existingLine.receivedBaseQuantity.toString())) {
            throw new Error(
              `Ordered quantity cannot be reduced below already received quantity (${existingLine.receivedBaseQuantity.toString()}).`
            );
          }
        }
      }
    }

    // Recalculate new lines
    const calculatedLines = request.lines.map((line, idx) => {
      const calc = PurchaseOrderService.calculateLineFinancials({
        orderedQuantity: line.orderedQuantity,
        unitPrice: line.unitPrice,
        conversionFactor: line.conversionFactor,
        discountType: line.discountType,
        discountValue: line.discountValue,
        taxRatePercent: line.taxRatePercent,
      });

      const existingLine = line.id ? po.lines.find((l) => l.id.toString() === line.id) : null;
      const receivedBase = existingLine ? existingLine.receivedBaseQuantity : new Decimal('0.0000');
      const remainingBase = new Decimal(calc.orderedBaseQuantity).minus(receivedBase);

      return {
        lineNumber: idx + 1,
        productId: BigInt(line.productId),
        variantId: line.variantId ? BigInt(line.variantId) : null,
        inventoryItemId: line.inventoryItemId ? BigInt(line.inventoryItemId) : null,
        purchaseUomId: BigInt(line.purchaseUomId),
        conversionFactor: new Decimal(calc.conversionFactor),
        orderedQuantity: new Decimal(calc.orderedQuantity),
        orderedBaseQuantity: new Decimal(calc.orderedBaseQuantity),
        receivedBaseQuantity: receivedBase,
        remainingBaseQuantity: Decimal.max(0, remainingBase),
        unitPrice: new Decimal(calc.unitPrice),
        discountType: line.discountType as any,
        discountValue: new Decimal(line.discountValue || '0'),
        discountAmount: new Decimal(calc.discountAmount),
        taxRatePercent: new Decimal(line.taxRatePercent || '0'),
        taxAmount: new Decimal(calc.taxAmount),
        lineTotal: new Decimal(calc.lineTotal),
        isInspectionRequired: line.isInspectionRequired,
        notes: line.notes ?? null,
        _calc: calc,
      };
    });

    const totals = PurchaseOrderService.calculateOrderTotals(
      calculatedLines.map((l) => l._calc)
    );

    const snapshot = {
      poNumber: po.poNumber,
      revisionNumber: po.revisionNumber,
      subtotal: po.subtotal.toString(),
      discountAmount: po.discountAmount.toString(),
      taxAmount: po.taxAmount.toString(),
      grandTotal: po.grandTotal.toString(),
      lines: po.lines.map((l) => ({
        lineNumber: l.lineNumber,
        productId: l.productId.toString(),
        orderedQuantity: l.orderedQuantity.toString(),
        orderedBaseQuantity: l.orderedBaseQuantity.toString(),
        unitPrice: l.unitPrice.toString(),
        lineTotal: l.lineTotal.toString(),
      })),
    };

    const nextRevNum = po.revisionNumber + 1;
    const actorId = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    return await prisma.$transaction(async (tx) => {
      // 1. Save revision history snapshot
      await tx.purchaseOrderRevision.create({
        data: {
          purchaseOrderId: po.id,
          revisionNumber: po.revisionNumber,
          snapshotJson: snapshot,
          revisionReason: request.revisionReason,
          revisedByEmployeeId: actorId,
        },
      });

      // 2. Delete old lines & recreate updated lines
      await tx.purchaseOrderLine.deleteMany({
        where: { purchaseOrderId: po.id },
      });

      const updatedPO = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: 'PENDING_APPROVAL', // Re-locks receiving until re-approved
          revisionNumber: nextRevNum,
          subtotal: new Decimal(totals.subtotal),
          discountAmount: new Decimal(totals.discountAmount),
          taxAmount: new Decimal(totals.taxAmount),
          grandTotal: new Decimal(totals.grandTotal),
          lines: {
            create: calculatedLines.map((l) => ({
              lineNumber: l.lineNumber,
              productId: l.productId,
              variantId: l.variantId,
              inventoryItemId: l.inventoryItemId,
              purchaseUomId: l.purchaseUomId,
              conversionFactor: l.conversionFactor,
              orderedQuantity: l.orderedQuantity,
              orderedBaseQuantity: l.orderedBaseQuantity,
              receivedBaseQuantity: l.receivedBaseQuantity,
              remainingBaseQuantity: l.remainingBaseQuantity,
              unitPrice: l.unitPrice,
              discountType: l.discountType,
              discountValue: l.discountValue,
              discountAmount: l.discountAmount,
              taxRatePercent: l.taxRatePercent,
              taxAmount: l.taxAmount,
              lineTotal: l.lineTotal,
              isInspectionRequired: l.isInspectionRequired,
              notes: l.notes,
            })),
          },
        },
        include: {
          branch: true,
          warehouse: true,
          supplier: true,
          currency: true,
          createdByEmployee: true,
          approvedByEmployee: true,
          lines: {
            include: { product: true, variant: true, purchaseUom: true },
            orderBy: { lineNumber: 'asc' },
          },
        },
      });

      return this.mapToDTO(updatedPO);
    });
  }

  /**
   * Close Purchase Order (e.g., short delivery agreed)
   */
  async closePurchaseOrder(
    id: string,
    closureReason: string,
    actorEmployeeId?: string
  ): Promise<PurchaseOrderDTO> {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: BigInt(id) },
    });
    if (!po) throw new Error('Purchase Order not found.');

    const updated = await prisma.purchaseOrder.update({
      where: { id: BigInt(id) },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        closureReason,
      },
      include: {
        branch: true,
        warehouse: true,
        supplier: true,
        currency: true,
        createdByEmployee: true,
        approvedByEmployee: true,
        lines: {
          include: { product: true, variant: true, purchaseUom: true },
          orderBy: { lineNumber: 'asc' },
        },
      },
    });

    return this.mapToDTO(updated);
  }

  /**
   * Recalculate fulfillment status (PARTIALLY_RECEIVED vs FULLY_RECEIVED) based on lines (US5)
   */
  async recalculateFulfillmentStatus(
    purchaseOrderId: bigint,
    tx?: any
  ): Promise<PurchaseOrderStatus> {
    const client = tx || prisma;
    const lines = await client.purchaseOrderLine.findMany({
      where: { purchaseOrderId },
    });

    let totalOrdered = new Decimal(0);
    let totalReceived = new Decimal(0);

    for (const line of lines) {
      totalOrdered = totalOrdered.plus(line.orderedBaseQuantity.toString());
      totalReceived = totalReceived.plus(line.receivedBaseQuantity.toString());
    }

    let newStatus: PurchaseOrderStatus = 'APPROVED';
    if (totalReceived.greaterThanOrEqualTo(totalOrdered) && totalOrdered.greaterThan(0)) {
      newStatus = 'FULLY_RECEIVED';
    } else if (totalReceived.greaterThan(0)) {
      newStatus = 'PARTIALLY_RECEIVED';
    }

    await client.purchaseOrder.update({
      where: { id: purchaseOrderId },
      data: { status: newStatus as any },
    });

    return newStatus;
  }

  /**
   * Get revision history snapshots for a PO (US9)
   */
  async getPurchaseOrderRevisions(poId: string) {
    const revisions = await prisma.purchaseOrderRevision.findMany({
      where: { purchaseOrderId: BigInt(poId) },
      include: {
        revisedByEmployee: true,
      },
      orderBy: { revisionNumber: 'desc' },
    });

    return revisions.map((rev) => ({
      id: rev.id.toString(),
      purchaseOrderId: rev.purchaseOrderId.toString(),
      revisionNumber: rev.revisionNumber,
      snapshotJson: rev.snapshotJson,
      revisionReason: rev.revisionReason,
      revisedByName: rev.revisedByEmployee
        ? `${rev.revisedByEmployee.firstName} ${rev.revisedByEmployee.lastName}`
        : null,
      createdAt: rev.createdAt.toISOString(),
    }));
  }

  /**
   * Helper: Map Prisma PO to DTO
   */
  private mapToDTO(po: any): PurchaseOrderDTO {
    return {
      id: po.id.toString(),
      companyId: po.companyId.toString(),
      branchId: po.branchId.toString(),
      branchName: po.branch?.name ?? '',
      warehouseId: po.warehouseId.toString(),
      warehouseName: po.warehouse?.name ?? '',
      supplierId: po.supplierId.toString(),
      supplierName: po.supplier?.name ?? '',
      supplierCode: po.supplier?.code ?? '',
      poNumber: po.poNumber,
      status: po.status as PurchaseOrderStatus,
      orderDate: po.orderDate.toISOString().split('T')[0],
      expectedDeliveryDate: po.expectedDeliveryDate
        ? po.expectedDeliveryDate.toISOString().split('T')[0]
        : null,
      currencyId: po.currencyId ? po.currencyId.toString() : null,
      currencyCode: po.currency?.code ?? null,
      exchangeRate: new Decimal(po.exchangeRate.toString()).toFixed(6),
      paymentTerms: po.paymentTerms ?? null,
      referenceNumber: po.referenceNumber ?? null,
      subtotal: new Decimal(po.subtotal.toString()).toFixed(4),
      discountAmount: new Decimal(po.discountAmount.toString()).toFixed(4),
      taxAmount: new Decimal(po.taxAmount.toString()).toFixed(4),
      grandTotal: new Decimal(po.grandTotal.toString()).toFixed(4),
      revisionNumber: po.revisionNumber,
      notes: po.notes ?? null,
      closureReason: po.closureReason ?? null,
      createdByEmployeeId: po.createdByEmployeeId ? po.createdByEmployeeId.toString() : null,
      createdByName: po.createdByEmployee
        ? `${po.createdByEmployee.firstName} ${po.createdByEmployee.lastName}`
        : null,
      approvedByEmployeeId: po.approvedByEmployeeId ? po.approvedByEmployeeId.toString() : null,
      approvedByName: po.approvedByEmployee
        ? `${po.approvedByEmployee.firstName} ${po.approvedByEmployee.lastName}`
        : null,
      approvedAt: po.approvedAt ? po.approvedAt.toISOString() : null,
      submittedAt: po.submittedAt ? po.submittedAt.toISOString() : null,
      closedAt: po.closedAt ? po.closedAt.toISOString() : null,
      lines: (po.lines || []).map((l: any): PurchaseOrderLineDTO => ({
        id: l.id.toString(),
        purchaseOrderId: l.purchaseOrderId.toString(),
        lineNumber: l.lineNumber,
        productId: l.productId.toString(),
        productName: l.product?.name ?? '',
        sku: l.variant?.sku || l.product?.primarySku || '',
        variantId: l.variantId ? l.variantId.toString() : null,
        variantName: l.variant?.variantName ?? null,
        inventoryItemId: l.inventoryItemId ? l.inventoryItemId.toString() : null,
        purchaseUomId: l.purchaseUomId.toString(),
        purchaseUomName: l.purchaseUom?.name ?? '',
        conversionFactor: new Decimal(l.conversionFactor.toString()).toFixed(6),
        orderedQuantity: new Decimal(l.orderedQuantity.toString()).toFixed(4),
        orderedBaseQuantity: new Decimal(l.orderedBaseQuantity.toString()).toFixed(4),
        receivedBaseQuantity: new Decimal(l.receivedBaseQuantity.toString()).toFixed(4),
        remainingBaseQuantity: new Decimal(l.remainingBaseQuantity.toString()).toFixed(4),
        unitPrice: new Decimal(l.unitPrice.toString()).toFixed(4),
        discountType: l.discountType ?? null,
        discountValue: new Decimal(l.discountValue.toString()).toFixed(4),
        discountAmount: new Decimal(l.discountAmount.toString()).toFixed(4),
        taxRatePercent: new Decimal(l.taxRatePercent.toString()).toFixed(4),
        taxAmount: new Decimal(l.taxAmount.toString()).toFixed(4),
        lineTotal: new Decimal(l.lineTotal.toString()).toFixed(4),
        isInspectionRequired: l.isInspectionRequired,
        notes: l.notes ?? null,
      })),
      createdAt: po.createdAt.toISOString(),
      updatedAt: po.updatedAt.toISOString(),
    };
  }
}
