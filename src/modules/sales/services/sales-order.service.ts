/**
 * Sales Order Service with Multi-Warehouse Reservation Integration
 * Feature: 010-transactions-management (US2: T022)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';
import {
  calculateTransactionLine,
  calculateDocumentTotals,
  toDecimal,
  formatDecimal4,
} from '@/modules/transactions/utils/currency-math';
import {
  CreateSalesOrderRequestSchema,
  ConfirmSalesOrderRequestSchema,
  type CreateSalesOrderRequest,
  type ConfirmSalesOrderRequest,
} from '../schemas/sales.schema';

export class SalesOrderService {
  /**
   * Create a Draft B2B Sales Order supporting lines allocated across multiple warehouses
   */
  async createSalesOrder(
    input: CreateSalesOrderRequest,
    actorEmployeeId?: string
  ) {
    const validated = CreateSalesOrderRequestSchema.parse(input);
    const branch = await prisma.branch.findUniqueOrThrow({
      where: { id: BigInt(validated.branchId) },
      include: { company: true },
    });

    const companyId = validated.companyId ? BigInt(validated.companyId) : branch.companyId;
    const customerId = BigInt(validated.customerId);

    const customer = await prisma.customer.findFirst({
      where: { id: customerId, companyId },
    });
    if (!customer || !customer.isActive) {
      throw new Error(`Active customer #${validated.customerId} not found.`);
    }

    let actorEmpId = actorEmployeeId ? BigInt(actorEmployeeId) : null;
    if (!actorEmpId) {
      const firstEmp = await prisma.employee.findFirstOrThrow({
        where: { status: 'ACTIVE' },
      });
      actorEmpId = firstEmp.id;
    }

    let currencyId = validated.currencyId || branch.company.defaultCurrencyId || undefined;
    if (!currencyId) {
      const curr = await prisma.currency.findFirstOrThrow({ where: { isActive: true } });
      currencyId = curr.id;
    }

    const lineCalcs = validated.lines.map((l) => {
      const calc = calculateTransactionLine({
        quantity: l.orderedQuantity,
        unitPrice: l.unitPrice,
        discountPercent: l.discountPercent,
        taxRatePercent: l.taxRate,
      });
      return {
        input: l,
        calc,
      };
    });

    const docTotals = calculateDocumentTotals(
      lineCalcs.map((lc) => ({
        grossAmount: lc.calc.grossAmount,
        discountAmount: lc.calc.discountAmount,
        taxAmount: lc.calc.taxAmount,
        lineTotal: lc.calc.lineTotal,
      }))
    );

    return await prisma.$transaction(async (tx) => {
      const seq = await documentSequenceService.generateDocumentNumber(
        {
          companyId: companyId.toString(),
          branchId: branch.id.toString(),
          documentType: 'SALES_ORDER',
        },
        tx
      );

      const order = await tx.salesOrder.create({
        data: {
          companyId,
          branchId: branch.id,
          customerId,
          orderNumber: seq.documentNumber,
          orderDate: validated.orderDate ? new Date(validated.orderDate) : new Date(),
          deliveryDate: validated.deliveryDate ? new Date(validated.deliveryDate) : null,
          status: 'DRAFT',
          currencyId,
          exchangeRate: new Prisma.Decimal(new Decimal(validated.exchangeRate).toFixed(6)),
          subtotal: new Prisma.Decimal(docTotals.subtotal),
          discountTotal: new Prisma.Decimal(docTotals.discountTotal),
          taxTotal: new Prisma.Decimal(docTotals.taxTotal),
          grandTotal: new Prisma.Decimal(docTotals.grandTotal),
          notes: validated.notes ?? null,
          createdByEmployeeId: actorEmpId!,
          lines: {
            create: lineCalcs.map(({ input: l, calc }) => ({
              inventoryItemId: BigInt(l.inventoryItemId),
              warehouseId: BigInt(l.warehouseId),
              orderedQuantity: new Prisma.Decimal(formatDecimal4(l.orderedQuantity)),
              fulfilledQuantity: new Prisma.Decimal('0.0000'),
              reservedQuantity: new Prisma.Decimal('0.0000'),
              unitPrice: new Prisma.Decimal(formatDecimal4(l.unitPrice)),
              discountPercent: new Prisma.Decimal(new Decimal(l.discountPercent).toFixed(2)),
              taxRate: new Prisma.Decimal(new Decimal(l.taxRate).toFixed(2)),
              lineTotal: new Prisma.Decimal(calc.lineTotal),
              priceListId: l.priceListId ? BigInt(l.priceListId) : null,
              priceListVersionId: l.priceListVersionId ? BigInt(l.priceListVersionId) : null,
              basePrice: l.basePrice ? new Prisma.Decimal(formatDecimal4(l.basePrice)) : null,
              priceSource: l.priceSource as any,
              pricingSnapshot: l.pricingSnapshot ?? undefined,
              manualPriceReason: l.manualPriceReason ?? null,
              approvedByUserId: l.approvedByUserId ? BigInt(l.approvedByUserId) : null,
            })),
          },
        },
        include: {
          customer: true,
          branch: true,
          lines: {
            include: {
              inventoryItem: {
                include: {
                  productVariant: { include: { product: true } },
                },
              },
              warehouse: true,
            },
          },
        },
      });

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: actorEmpId,
          eventType: 'SALES_ORDER_CREATED',
          targetEntityType: 'SalesOrder',
          targetEntityId: order.id.toString(),
          newValues: {
            orderNumber: order.orderNumber,
            grandTotal: docTotals.grandTotal,
            linesCount: order.lines.length,
          },
        },
        tx
      );

      return this.mapSalesOrderDTO(order);
    });
  }

  /**
   * Confirm a Draft Sales Order and lock soft reservations across assigned line warehouses
   */
  async confirmSalesOrder(
    input: ConfirmSalesOrderRequest,
    actorEmployeeId?: string
  ) {
    const validated = ConfirmSalesOrderRequestSchema.parse(input);
    const salesOrderId = BigInt(validated.salesOrderId);

    return await prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.findUnique({
        where: { id: salesOrderId },
        include: {
          lines: true,
          customer: true,
        },
      });

      if (!order) {
        throw new Error(`Sales Order #${validated.salesOrderId} not found.`);
      }

      if (order.status !== 'DRAFT') {
        throw new Error(
          `Sales Order ${order.orderNumber} cannot be confirmed from ${order.status} status.`
        );
      }

      const actorEmpId = actorEmployeeId
        ? BigInt(actorEmployeeId)
        : order.createdByEmployeeId;

      // Create StockReservation header for traceability
      const expiresAt = new Date(
        Date.now() + validated.reservationExpiryHours * 3600 * 1000
      );
      const reservationNumber = `RES-SO-${order.orderNumber}-${Date.now().toString().slice(-4)}`;

      const stockRes = await tx.stockReservation.create({
        data: {
          companyId: order.companyId,
          reservationNumber,
          referenceType: 'SALES_ORDER',
          referenceId: order.orderNumber,
          status: 'ACTIVE',
          expiresAt,
          notes: `Auto-reserved for Sales Order ${order.orderNumber}`,
          createdByEmployeeId: actorEmpId,
        },
      });

      // Lock and reserve each SalesOrderLine in its designated warehouse
      for (const line of order.lines) {
        const orderedQty = toDecimal(line.orderedQuantity.toString());

        const lockedBalances: Array<{
          id: bigint;
          location_id: bigint | null;
          batch_id: bigint | null;
          quantity_on_hand: Prisma.Decimal;
          quantity_reserved: Prisma.Decimal;
        }> = await tx.$queryRaw`
          SELECT id, location_id, batch_id, quantity_on_hand, quantity_reserved
          FROM public.stock_balances
          WHERE company_id = ${order.companyId}
            AND inventory_item_id = ${line.inventoryItemId}
            AND warehouse_id = ${line.warehouseId}
            AND stock_status = 'AVAILABLE'::"StockStatus"
          ORDER BY (quantity_on_hand - quantity_reserved) DESC, id ASC
          FOR UPDATE
        `;

        const totalAvailable = lockedBalances.reduce((acc, row) => {
          const onHand = new Decimal(row.quantity_on_hand.toString());
          const reserved = new Decimal(row.quantity_reserved.toString());
          return acc.plus(Decimal.max(0, onHand.minus(reserved)));
        }, new Decimal(0));

        if (totalAvailable.lessThan(orderedQty)) {
          throw new Error(
            `Insufficient available stock to confirm Sales Order ${order.orderNumber} for item #${line.inventoryItemId.toString()} at warehouse #${line.warehouseId.toString()}: requested ${orderedQty.toFixed(
              4
            )}, available ${totalAvailable.toFixed(4)}.`
          );
        }

        let remainingToReserve = orderedQty;
        for (const row of lockedBalances) {
          if (remainingToReserve.lte(0)) break;
          const onHand = new Decimal(row.quantity_on_hand.toString());
          const reserved = new Decimal(row.quantity_reserved.toString());
          const avail = Decimal.max(0, onHand.minus(reserved));
          if (avail.lte(0)) continue;

          const alloc = Decimal.min(remainingToReserve, avail);
          remainingToReserve = remainingToReserve.minus(alloc);
          const nextReserved = reserved.plus(alloc);

          await tx.$executeRaw`
            UPDATE public.stock_balances
            SET quantity_reserved = ${nextReserved.toFixed(4)}::numeric,
                version = version + 1,
                updated_at = now()
            WHERE id = ${row.id}
          `;

          await tx.stockReservationLine.create({
            data: {
              reservationId: stockRes.id,
              inventoryItemId: line.inventoryItemId,
              warehouseId: line.warehouseId,
              locationId: row.location_id ? BigInt(row.location_id) : null,
              batchId: row.batch_id ? BigInt(row.batch_id) : null,
              quantityRequested: new Prisma.Decimal(alloc.toFixed(4)),
              quantityReserved: new Prisma.Decimal(alloc.toFixed(4)),
              quantityFulfilled: new Prisma.Decimal('0.0000'),
              quantityReleased: new Prisma.Decimal('0.0000'),
            },
          });
        }

        await tx.salesOrderLine.update({
          where: { id: line.id },
          data: {
            reservedQuantity: new Prisma.Decimal(orderedQty.toFixed(4)),
          },
        });
      }

      const confirmed = await tx.salesOrder.update({
        where: { id: order.id },
        data: { status: 'CONFIRMED' },
        include: {
          customer: true,
          branch: true,
          lines: {
            include: {
              inventoryItem: {
                include: {
                  productVariant: { include: { product: true } },
                },
              },
              warehouse: true,
            },
          },
        },
      });

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: actorEmpId,
          eventType: 'SALES_ORDER_CONFIRMED',
          targetEntityType: 'SalesOrder',
          targetEntityId: confirmed.id.toString(),
          newValues: {
            orderNumber: confirmed.orderNumber,
            status: 'CONFIRMED',
            reservationNumber,
          },
        },
        tx
      );

      return this.mapSalesOrderDTO(confirmed);
    });
  }

  /**
   * Cancel a Sales Order and release any unfulfilled reserved stock
   */
  async cancelSalesOrder(salesOrderId: string, reason: string, actorEmployeeId?: string) {
    return await prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.findUnique({
        where: { id: BigInt(salesOrderId) },
        include: { lines: true },
      });

      if (!order) {
        throw new Error(`Sales Order #${salesOrderId} not found.`);
      }
      if (order.status === 'FULFILLED' || order.status === 'CANCELLED') {
        throw new Error(`Cannot cancel Sales Order in ${order.status} status.`);
      }

      // Release remaining reserved quantities on each line
      for (const line of order.lines) {
        const remReserved = Decimal.max(
          0,
          toDecimal(line.reservedQuantity.toString()).minus(
            toDecimal(line.fulfilledQuantity.toString())
          )
        );
        if (remReserved.gt(0)) {
          const lockedRows: Array<{ id: bigint; quantity_reserved: Prisma.Decimal }> =
            await tx.$queryRaw`
              SELECT id, quantity_reserved
              FROM public.stock_balances
              WHERE company_id = ${order.companyId}
                AND inventory_item_id = ${line.inventoryItemId}
                AND warehouse_id = ${line.warehouseId}
                AND stock_status = 'AVAILABLE'::"StockStatus"
              FOR UPDATE
            `;

          let toRelease = remReserved;
          for (const row of lockedRows) {
            if (toRelease.lte(0)) break;
            const curRes = new Decimal(row.quantity_reserved.toString());
            if (curRes.lte(0)) continue;
            const rel = Decimal.min(toRelease, curRes);
            toRelease = toRelease.minus(rel);
            const nextRes = Decimal.max(0, curRes.minus(rel));

            await tx.$executeRaw`
              UPDATE public.stock_balances
              SET quantity_reserved = ${nextRes.toFixed(4)}::numeric,
                  version = version + 1,
                  updated_at = now()
              WHERE id = ${row.id}
            `;
          }

          await tx.salesOrderLine.update({
            where: { id: line.id },
            data: { reservedQuantity: new Prisma.Decimal('0.0000') },
          });
        }
      }

      const cancelled = await tx.salesOrder.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          notes: order.notes ? `${order.notes} | Cancelled: ${reason}` : `Cancelled: ${reason}`,
        },
        include: {
          customer: true,
          branch: true,
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
              warehouse: true,
            },
          },
        },
      });

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: actorEmployeeId || order.createdByEmployeeId.toString(),
          eventType: 'SALES_ORDER_CANCELLED',
          targetEntityType: 'SalesOrder',
          targetEntityId: order.id.toString(),
          reason,
        },
        tx
      );

      return this.mapSalesOrderDTO(cancelled);
    });
  }

  /**
   * Get Sales Order by ID with lines and linked invoices
   */
  async getSalesOrderById(salesOrderId: string) {
    const order = await prisma.salesOrder.findUnique({
      where: { id: BigInt(salesOrderId) },
      include: {
        customer: true,
        branch: true,
        salesInvoices: true,
        lines: {
          include: {
            inventoryItem: {
              include: { productVariant: { include: { product: true } } },
            },
            warehouse: true,
          },
        },
      },
    });
    if (!order) {
      throw new Error(`Sales Order #${salesOrderId} not found.`);
    }
    return this.mapSalesOrderDTO(order);
  }

  /**
   * List Sales Orders with filters
   */
  async listSalesOrders(params: {
    companyId: string;
    branchId?: string;
    customerId?: string;
    status?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = params.page || 1;
    const pageSize = params.pageSize || 20;
    const where: Prisma.SalesOrderWhereInput = {
      companyId: BigInt(params.companyId),
      ...(params.branchId ? { branchId: BigInt(params.branchId) } : {}),
      ...(params.customerId ? { customerId: BigInt(params.customerId) } : {}),
      ...(params.status ? { status: params.status as any } : {}),
      ...(params.search
        ? {
            OR: [
              { orderNumber: { contains: params.search, mode: 'insensitive' } },
              { customer: { name: { contains: params.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.salesOrder.count({ where }),
      prisma.salesOrder.findMany({
        where,
        include: {
          customer: true,
          branch: true,
          salesInvoices: true,
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
              warehouse: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => this.mapSalesOrderDTO(r)),
    };
  }

  public mapSalesOrderDTO(order: any) {
    return {
      id: order.id.toString(),
      companyId: order.companyId.toString(),
      branchId: order.branchId.toString(),
      branchName: order.branch?.name || '',
      customerId: order.customerId.toString(),
      customerName: order.customer?.name || '',
      orderNumber: order.orderNumber,
      orderDate: order.orderDate.toISOString(),
      deliveryDate: order.deliveryDate ? order.deliveryDate.toISOString() : null,
      status: order.status,
      currencyId: order.currencyId,
      exchangeRate: new Decimal(order.exchangeRate.toString()).toFixed(6),
      subtotal: formatDecimal4(order.subtotal.toString()),
      discountTotal: formatDecimal4(order.discountTotal.toString()),
      taxTotal: formatDecimal4(order.taxTotal.toString()),
      grandTotal: formatDecimal4(order.grandTotal.toString()),
      notes: order.notes,
      createdAt: order.createdAt.toISOString(),
      invoices: (order.salesInvoices || []).map((inv: any) => ({
        id: inv.id.toString(),
        invoiceNumber: inv.invoiceNumber,
        status: inv.status,
        paymentStatus: inv.paymentStatus,
        grandTotal: formatDecimal4(inv.grandTotal.toString()),
      })),
      lines: (order.lines || []).map((l: any) => ({
        id: l.id.toString(),
        inventoryItemId: l.inventoryItemId.toString(),
        itemName:
          l.inventoryItem?.productVariant?.product?.name ||
          l.inventoryItem?.inventoryCode ||
          'Item',
        itemSku:
          l.inventoryItem?.productVariant?.sku || l.inventoryItem?.inventoryCode || '',
        warehouseId: l.warehouseId.toString(),
        warehouseName: l.warehouse?.name || '',
        orderedQuantity: formatDecimal4(l.orderedQuantity.toString()),
        reservedQuantity: formatDecimal4(l.reservedQuantity.toString()),
        fulfilledQuantity: formatDecimal4(l.fulfilledQuantity.toString()),
        remainingQuantity: Decimal.max(
          0,
          toDecimal(l.orderedQuantity.toString()).minus(
            toDecimal(l.fulfilledQuantity.toString())
          )
        ).toFixed(4),
        unitPrice: formatDecimal4(l.unitPrice.toString()),
        discountPercent: new Decimal(l.discountPercent.toString()).toFixed(2),
        taxRate: new Decimal(l.taxRate.toString()).toFixed(2),
        lineTotal: formatDecimal4(l.lineTotal.toString()),
      })),
    };
  }
}

export const salesOrderService = new SalesOrderService();

