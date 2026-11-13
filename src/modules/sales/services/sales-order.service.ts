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
import {
  promotionCalculationService,
  type PromotionCalculationResult,
} from '@/modules/promotions/services/promotion-calculation.service';
import { promotionApplicationService } from '@/modules/promotions/services/promotion-application.service';
import { salesChannelExecutionService } from '@/modules/sales-channels/services/sales-channel-execution.service';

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

    let promoCalcResult: PromotionCalculationResult | null = null;
    if (validated.applyPromotions !== false) {
      const invRecords = await prisma.inventoryItem.findMany({
        where: {
          id: { in: validated.lines.map((l) => BigInt(l.inventoryItemId)) },
          companyId,
        },
        include: { productVariant: { include: { product: true } } },
      });
      const invMap = new Map(invRecords.map((r) => [r.id.toString(), r]));

      promoCalcResult = await promotionCalculationService.calculate({
        companyId: companyId.toString(),
        branchId: branch.id.toString(),
        warehouseId: validated.lines[0]?.warehouseId ?? null,
        channel: validated.channel ?? 'B2B_WHOLESALE',
        salesChannelId: validated.salesChannelId ?? null,
        salesChannelCode: validated.channel ?? null,
        customerId: customerId.toString(),
        customerGroupId: customer.customerGroupId ? customer.customerGroupId.toString() : null,
        couponCodes: validated.couponCodes ?? [],
        isSimulation: false,
        lines: validated.lines.map((l, idx) => {
          const rec = invMap.get(l.inventoryItemId);
          return {
            lineId: `so_line_${idx}`,
            inventoryItemId: l.inventoryItemId,
            productId: rec?.productVariant?.productId?.toString() ?? null,
            variantId: rec?.productVariantId?.toString() ?? null,
            categoryId: rec?.productVariant?.product?.categoryId?.toString() ?? null,
            brandId: rec?.productVariant?.product?.brandId?.toString() ?? null,
            quantity: l.orderedQuantity,
            unitPrice: l.unitPrice,
            lineSubtotal: new Decimal(l.orderedQuantity)
              .times(new Decimal(l.unitPrice))
              .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
              .toFixed(4),
          };
        }),
      });
    }

    const lineCalcs = validated.lines.map((l, idx) => {
      const lineId = `so_line_${idx}`;
      const promoAlloc = promoCalcResult?.lineAllocations.find((la) => la.lineId === lineId);
      const promoDiscDec = new Decimal(promoAlloc?.discountAmount ?? '0');
      const grossDec = new Decimal(l.orderedQuantity).times(new Decimal(l.unitPrice));
      const manualDiscDec = grossDec.times(new Decimal(l.discountPercent || '0')).div(100);
      const combinedDiscDec = Decimal.min(grossDec, promoDiscDec.plus(manualDiscDec));

      const calc = calculateTransactionLine({
        quantity: l.orderedQuantity,
        unitPrice: l.unitPrice,
        discountAmount: combinedDiscDec.toFixed(4),
        taxRatePercent: l.taxRate,
      });
      return {
        lineId,
        input: l,
        calc,
        promoDisc: promoDiscDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
        manualDisc: manualDiscDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      };
    });

    const giftOrderLines =
      promoCalcResult?.giftLines
        .filter((g) => g.giftInventoryItemId && new Decimal(g.giftQuantity).gt(0))
        .map((g, gi) => {
          if (!g.stockSufficient) {
            throw new Error(
              `Insufficient warehouse stock for promotional gift item #${g.giftInventoryItemId}.`
            );
          }
          return {
            lineId: `so_gift_${gi}_${g.giftInventoryItemId}`,
            inventoryItemId: g.giftInventoryItemId!,
            warehouseId: g.giftWarehouseId ?? validated.lines[0].warehouseId,
            orderedQuantity: g.giftQuantity,
            sourcePromotionId: g.promotionId,
            sourcePromotionVersionId: g.promotionVersionId,
          };
        }) ?? [];

    const docTotals = calculateDocumentTotals(
      lineCalcs.map((lc) => ({
        grossAmount: lc.calc.grossAmount,
        discountAmount: lc.calc.discountAmount,
        taxAmount: lc.calc.taxAmount,
        lineTotal: lc.calc.lineTotal,
      }))
    );

    return await prisma.$transaction(async (tx) => {
      if (validated.salesChannelId && validated.enforceChannelRules !== false) {
        await salesChannelExecutionService.validateChannelCheckoutRules(tx, {
          companyId: companyId.toString(),
          channelId: validated.salesChannelId,
          customerId: customerId.toString(),
          orderTotal: docTotals.grandTotal,
          currencyId,
          items: validated.lines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            warehouseId: l.warehouseId,
            quantity: l.orderedQuantity,
          })),
          payments: validated.paymentMethodCode
            ? [
                {
                  paymentMethodCode: validated.paymentMethodCode,
                  salesChannelPaymentMethodId: validated.salesChannelPaymentMethodId ?? null,
                  amount: docTotals.grandTotal,
                },
              ]
            : undefined,
        });
      }

      if (validated.shippingAddressId) {
        const addr = await tx.customerAddress.findFirst({
          where: {
            id: BigInt(validated.shippingAddressId),
            customerId,
            companyId,
            isActive: true,
          },
        });
        if (!addr) {
          throw new Error(`Shipping address #${validated.shippingAddressId} not found or inactive for customer.`);
        }
      }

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
          salesChannel: validated.channel ?? 'DIRECT_SALES',
          salesChannelId: validated.salesChannelId ?? null,
          shippingAddressId: validated.shippingAddressId ? BigInt(validated.shippingAddressId) : null,
          deliveryMethodCode: validated.deliveryMethodCode ?? null,
          notes: validated.notes ?? null,
          createdByEmployeeId: actorEmpId!,
          lines: {
            create: [
              ...lineCalcs.map(({ input: l, calc, promoDisc, manualDisc }) => ({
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
                originalUnitPrice: (l as any).originalUnitPrice
                  ? new Prisma.Decimal(formatDecimal4((l as any).originalUnitPrice))
                  : l.basePrice
                    ? new Prisma.Decimal(formatDecimal4(l.basePrice))
                    : null,
                pricingSnapshot: l.pricingSnapshot ?? undefined,
                isGiftLine: false,
                promotionDiscountAmount: new Prisma.Decimal(promoDisc),
                manualDiscountAmount: new Prisma.Decimal(manualDisc),
              })),
              ...giftOrderLines.map((g) => ({
                inventoryItemId: BigInt(g.inventoryItemId),
                warehouseId: BigInt(g.warehouseId),
                orderedQuantity: new Prisma.Decimal(formatDecimal4(g.orderedQuantity)),
                fulfilledQuantity: new Prisma.Decimal('0.0000'),
                reservedQuantity: new Prisma.Decimal('0.0000'),
                unitPrice: new Prisma.Decimal('0.0000'),
                discountPercent: new Prisma.Decimal('0.00'),
                taxRate: new Prisma.Decimal('0.00'),
                lineTotal: new Prisma.Decimal('0.0000'),
                isGiftLine: true,
                sourcePromotionId: BigInt(g.sourcePromotionId),
                sourcePromotionVersionId: BigInt(g.sourcePromotionVersionId),
                promotionDiscountAmount: new Prisma.Decimal('0.0000'),
                manualDiscountAmount: new Prisma.Decimal('0.0000'),
              })),
            ],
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

      if (promoCalcResult && promoCalcResult.appliedPromotions.length > 0) {
        const persistedLinks = [
          ...lineCalcs.map((lc, i) => ({
            lineId: lc.lineId,
            salesOrderLineId: order.lines[i]?.id.toString() ?? null,
            inventoryItemId: lc.input.inventoryItemId,
            quantity: formatDecimal4(lc.input.orderedQuantity),
            unitPriceBefore: formatDecimal4(lc.input.unitPrice),
            isGiftLine: false,
          })),
          ...giftOrderLines.map((gl, gi) => ({
            lineId: gl.lineId,
            salesOrderLineId: order.lines[lineCalcs.length + gi]?.id.toString() ?? null,
            inventoryItemId: gl.inventoryItemId,
            quantity: formatDecimal4(gl.orderedQuantity),
            unitPriceBefore: '0.0000',
            isGiftLine: true,
            sourcePromotionId: gl.sourcePromotionId,
          })),
        ];

        await promotionApplicationService.persistApplicationsInTx(tx, {
          companyId: companyId.toString(),
          branchId: branch.id.toString(),
          channel: validated.channel ?? 'B2B_WHOLESALE',
          salesOrderId: order.id.toString(),
          customerId: customerId.toString(),
          cashierEmployeeId: actorEmpId?.toString() ?? null,
          idempotencyKey: `SO-${order.id.toString()}`,
          calculationResult: promoCalcResult,
          persistedLines: persistedLinks,
        });
      }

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

      let expiryHours = validated.reservationExpiryHours;
      if (order.salesChannelId) {
        const orderSettings = await tx.salesChannelOrderSettings.findUnique({
          where: { salesChannelId: order.salesChannelId },
        });
        if (orderSettings?.reservationExpiryMinutes) {
          expiryHours = orderSettings.reservationExpiryMinutes / 60;
        }
      } else if (validated.reservationExpiryMinutes) {
        expiryHours = validated.reservationExpiryMinutes / 60;
      }

      // Create StockReservation header for traceability
      const expiresAt = new Date(
        Date.now() + expiryHours * 3600 * 1000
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

      // Sort lines deterministically to prevent deadlocks across concurrent orders
      const sortedLines = [...order.lines].sort(
        (a, b) => Number(a.inventoryItemId - b.inventoryItemId) || Number(a.warehouseId - b.warehouseId)
      );

      // Lock and reserve each SalesOrderLine in its designated warehouse
      for (const line of sortedLines) {
        const orderedQty = toDecimal(line.orderedQuantity.toString());

        if (order.salesChannelId && validated.enforceChannelRules !== false) {
          await salesChannelExecutionService.assertChannelStockAvailabilityForUpdate(tx, {
            companyId: order.companyId.toString(),
            channelId: order.salesChannelId,
            items: [
              {
                inventoryItemId: line.inventoryItemId.toString(),
                warehouseId: line.warehouseId.toString(),
                quantity: orderedQty.toFixed(4),
              },
            ],
          });
        }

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

      if (order.salesChannelId) {
        await salesChannelExecutionService.emitReadyForShipmentEventIfEligible(tx, {
          companyId: order.companyId.toString(),
          salesOrderId: confirmed.id.toString(),
          triggerStage: 'ON_ORDER_CONFIRMED',
        });
      }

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

      if (order.salesChannelId) {
        const orderSettings = await tx.salesChannelOrderSettings.findUnique({
          where: { salesChannelId: order.salesChannelId },
        });
        if (orderSettings?.allowOrderCancellation === false) {
          throw new Error('Order cancellation is not permitted for this sales channel.');
        }
      }

      // Cancel linked active stock reservations
      await tx.stockReservation.updateMany({
        where: {
          companyId: order.companyId,
          referenceType: 'SALES_ORDER',
          referenceId: order.orderNumber,
          status: 'ACTIVE',
        },
        data: {
          status: 'CANCELLED',
        },
      });

      // Release remaining reserved quantities on each line in deterministic order
      const sortedCancelLines = [...order.lines].sort(
        (a, b) => Number(a.inventoryItemId - b.inventoryItemId) || Number(a.warehouseId - b.warehouseId)
      );

      for (const line of sortedCancelLines) {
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
      salesChannel: order.salesChannel ?? null,
      salesChannelId: order.salesChannelId ?? null,
      shippingAddressId: order.shippingAddressId ? order.shippingAddressId.toString() : null,
      deliveryMethodCode: order.deliveryMethodCode ?? null,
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

