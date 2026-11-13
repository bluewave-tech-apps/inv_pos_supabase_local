/**
 * Sales Invoicing Service for Internal B2B Sales
 * Feature: 010-transactions-management (US2: T024)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { transactionPostingEngine } from '@/modules/transactions/services/transaction-posting-engine.service';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';
import {
  calculateTransactionLine,
  calculateDocumentTotals,
  toDecimal,
  formatDecimal4,
} from '@/modules/transactions/utils/currency-math';
import {
  CreateSalesInvoiceRequestSchema,
  type CreateSalesInvoiceRequest,
} from '../schemas/sales.schema';
import {
  promotionCalculationService,
  type PromotionCalculationResult,
} from '@/modules/promotions/services/promotion-calculation.service';
import { promotionApplicationService } from '@/modules/promotions/services/promotion-application.service';
import { salesChannelExecutionService } from '@/modules/sales-channels/services/sales-channel-execution.service';

export class SalesInvoiceService {
  /**
   * Create and post a direct B2B Sales Invoice with atomic stock deduction and credit limit enforcement
   */
  async createAndPostSalesInvoice(
    input: CreateSalesInvoiceRequest,
    actorEmployeeId?: string,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = CreateSalesInvoiceRequestSchema.parse(input);

    const runInTx = async (tx: Prisma.TransactionClient) => {
      // Idempotency check
      const existing = await tx.salesInvoice.findUnique({
        where: { idempotencyKey: validated.idempotencyKey },
        include: {
          customer: true,
          branch: true,
          warehouse: true,
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
              warehouse: true,
            },
          },
          paymentAllocations: {
            include: { paymentTransaction: true },
          },
        },
      });
      if (existing) {
        return this.mapSalesInvoiceDTO(existing, true);
      }

      const branch = await tx.branch.findUniqueOrThrow({
        where: { id: BigInt(validated.branchId) },
        include: { company: true },
      });
      const companyId = validated.companyId ? BigInt(validated.companyId) : branch.companyId;
      const customerId = BigInt(validated.customerId);
      const headerWarehouseId = BigInt(validated.warehouseId);

      const customer = await tx.customer.findUniqueOrThrow({
        where: { id: customerId },
      });

      let actorEmpId = actorEmployeeId ? BigInt(actorEmployeeId) : null;
      if (!actorEmpId) {
        const emp = await tx.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
        actorEmpId = emp.id;
      }

      let currencyId = validated.currencyId || branch.company.defaultCurrencyId || undefined;
      if (!currencyId) {
        const curr = await tx.currency.findFirstOrThrow({ where: { isActive: true } });
        currencyId = curr.id;
      }

      let promoCalcResult: PromotionCalculationResult | null = null;
      if (validated.applyPromotions !== false) {
        const invRecords = await tx.inventoryItem.findMany({
          where: {
            id: { in: validated.items.map((it) => BigInt(it.inventoryItemId)) },
            companyId,
          },
          include: { productVariant: { include: { product: true } } },
        });
        const invMap = new Map(invRecords.map((r) => [r.id.toString(), r]));

        promoCalcResult = await promotionCalculationService.calculate({
          companyId: companyId.toString(),
          branchId: branch.id.toString(),
          warehouseId: headerWarehouseId.toString(),
          channel: validated.channel ?? 'B2B_WHOLESALE',
          customerId: customerId.toString(),
          customerGroupId: customer.customerGroupId ? customer.customerGroupId.toString() : null,
          couponCodes: validated.couponCodes ?? [],
          isSimulation: false,
          lines: validated.items.map((it, idx) => {
            const rec = invMap.get(it.inventoryItemId);
            return {
              lineId: `inv_line_${idx}`,
              inventoryItemId: it.inventoryItemId,
              productId: rec?.productVariant?.productId?.toString() ?? null,
              variantId: rec?.productVariantId?.toString() ?? null,
              categoryId: rec?.productVariant?.product?.categoryId?.toString() ?? null,
              brandId: rec?.productVariant?.product?.brandId?.toString() ?? null,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              lineSubtotal: new Decimal(it.quantity)
                .times(new Decimal(it.unitPrice))
                .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
                .toFixed(4),
            };
          }),
        });
      }

      const lineCalcs = validated.items.map((item, idx) => {
        const lineId = `inv_line_${idx}`;
        const promoAlloc = promoCalcResult?.lineAllocations.find((la) => la.lineId === lineId);
        const promoDiscDec = new Decimal(promoAlloc?.discountAmount ?? '0');
        const manualDiscDec = new Decimal(item.discountAmount ?? '0');
        const grossDec = new Decimal(item.quantity).times(new Decimal(item.unitPrice));
        const combinedDisc = Decimal.min(grossDec, promoDiscDec.plus(manualDiscDec)).toFixed(4);

        const calc = calculateTransactionLine({
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discountAmount: combinedDisc,
          taxAmount: item.taxAmount,
        });
        return {
          lineId,
          item,
          calc,
          promoDisc: promoDiscDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
          manualDisc: manualDiscDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
        };
      });

      const giftInvoiceLines =
        promoCalcResult?.giftLines
          .filter((g) => g.giftInventoryItemId && new Decimal(g.giftQuantity).gt(0))
          .map((g, gi) => {
            if (!g.stockSufficient) {
              throw new Error(
                `Insufficient warehouse stock for promotional gift item #${g.giftInventoryItemId}.`
              );
            }
            return {
              lineId: `inv_gift_${gi}_${g.giftInventoryItemId}`,
              inventoryItemId: g.giftInventoryItemId!,
              warehouseId: g.giftWarehouseId ?? headerWarehouseId.toString(),
              quantity: g.giftQuantity,
              unitOfMeasureId: validated.items[0].unitOfMeasureId,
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

      const grandTotalDec = toDecimal(docTotals.grandTotal);

      // Customer Credit Limit Governance Check (if creditLimit > 0)
      const creditLimitDec = toDecimal(customer.creditLimit.toString());
      const currentBalDec = toDecimal(customer.currentBalance.toString());
      if (
        creditLimitDec.greaterThan(0) &&
        currentBalDec.plus(grandTotalDec).greaterThan(creditLimitDec)
      ) {
        throw new Error(
          `Customer ${customer.name} credit limit exceeded: limit ${formatDecimal4(
            creditLimitDec
          )}, current balance ${formatDecimal4(currentBalDec)}, new invoice ${formatDecimal4(
            grandTotalDec
          )}.`
        );
      }

      const seq = await documentSequenceService.generateDocumentNumber(
        {
          companyId: companyId.toString(),
          branchId: branch.id.toString(),
          documentType: 'SALES_INVOICE',
        },
        tx
      );

      const now = validated.invoiceDate ? new Date(validated.invoiceDate) : new Date();

      let orderLinesMap = new Map<string, any>();
      let effectiveSalesChannel = (validated as any).salesChannel ?? validated.channel ?? 'DIRECT_SALES';
      let effectiveSalesChannelId = (validated as any).salesChannelId ?? null;

      if (validated.salesOrderId) {
        const so = await tx.salesOrder.findUnique({
          where: { id: BigInt(validated.salesOrderId) },
          include: { lines: true },
        });
        if (so) {
          effectiveSalesChannel = (validated as any).salesChannel ?? so.salesChannel ?? 'DIRECT_SALES';
          effectiveSalesChannelId = (validated as any).salesChannelId ?? so.salesChannelId ?? null;
          so.lines.forEach((sol) => {
            orderLinesMap.set(sol.inventoryItemId.toString(), sol);
          });
        }
      }

      if (effectiveSalesChannelId) {
        await salesChannelExecutionService.validateChannelCheckoutRules(tx, {
          companyId: companyId.toString(),
          channelId: effectiveSalesChannelId,
          customerId: customerId.toString(),
          orderTotal: docTotals.grandTotal,
          currencyId,
          items: validated.items.map((it) => ({
            inventoryItemId: it.inventoryItemId,
            warehouseId: it.warehouseId ?? headerWarehouseId.toString(),
            quantity: it.quantity,
          })),
        });
      }

      const createdInvoice = await tx.salesInvoice.create({
        data: {
          companyId,
          branchId: branch.id,
          warehouseId: headerWarehouseId,
          salesOrderId: validated.salesOrderId ? BigInt(validated.salesOrderId) : null,
          salesChannel: effectiveSalesChannel,
          salesChannelId: effectiveSalesChannelId,
          customerId,
          invoiceNumber: seq.documentNumber,
          invoiceDate: now,
          status: 'POSTED',
          paymentStatus: 'UNPAID',
          currencyId,
          exchangeRate: new Prisma.Decimal(new Decimal(validated.exchangeRate).toFixed(6)),
          subtotal: new Prisma.Decimal(docTotals.subtotal),
          discountAmount: new Prisma.Decimal(docTotals.discountTotal),
          taxAmount: new Prisma.Decimal(docTotals.taxTotal),
          grandTotal: new Prisma.Decimal(docTotals.grandTotal),
          paidAmount: new Prisma.Decimal('0.0000'),
          outstandingAmount: new Prisma.Decimal(docTotals.grandTotal),
          idempotencyKey: validated.idempotencyKey,
          cashierEmployeeId: actorEmpId!,
          notes: validated.notes ?? null,
          postedAt: new Date(),
          lines: {
            create: [
              ...lineCalcs.map(({ item, calc, promoDisc, manualDisc }) => {
                const soLine = orderLinesMap.get(item.inventoryItemId);
                const priceListId = item.priceListId
                  ? BigInt(item.priceListId)
                  : (soLine?.priceListId ?? null);
                const priceListVersionId = item.priceListVersionId
                  ? BigInt(item.priceListVersionId)
                  : (soLine?.priceListVersionId ?? null);
                const originalUnitPrice = item.basePrice
                  ? new Prisma.Decimal(formatDecimal4(item.basePrice))
                  : null;
                const pricingSnapshot = item.pricingSnapshot ?? soLine?.pricingSnapshot ?? undefined;

                return {
                  inventoryItemId: BigInt(item.inventoryItemId),
                  warehouseId: item.warehouseId ? BigInt(item.warehouseId) : headerWarehouseId,
                  locationId: item.locationId ? BigInt(item.locationId) : null,
                  batchId: item.batchId ? BigInt(item.batchId) : null,
                  quantity: new Prisma.Decimal(formatDecimal4(item.quantity)),
                  unitOfMeasureId: BigInt(item.unitOfMeasureId),
                  unitPrice: new Prisma.Decimal(formatDecimal4(item.unitPrice)),
                  unitCostSnapshot: new Prisma.Decimal('0.0000'),
                  discountAmount: new Prisma.Decimal(calc.discountAmount),
                  taxAmount: new Prisma.Decimal(calc.taxAmount),
                  lineTotal: new Prisma.Decimal(calc.lineTotal),
                  returnedQuantity: new Prisma.Decimal('0.0000'),
                  priceListId,
                  priceListVersionId,
                  originalUnitPrice,
                  pricingSnapshot,
                  isGiftLine: false,
                  promotionDiscountAmount: new Prisma.Decimal(promoDisc),
                  manualDiscountAmount: new Prisma.Decimal(manualDisc),
                };
              }),
              ...giftInvoiceLines.map((gl) => ({
                inventoryItemId: BigInt(gl.inventoryItemId),
                warehouseId: BigInt(gl.warehouseId),
                quantity: new Prisma.Decimal(formatDecimal4(gl.quantity)),
                unitOfMeasureId: BigInt(gl.unitOfMeasureId),
                unitPrice: new Prisma.Decimal('0.0000'),
                unitCostSnapshot: new Prisma.Decimal('0.0000'),
                discountAmount: new Prisma.Decimal('0.0000'),
                taxAmount: new Prisma.Decimal('0.0000'),
                lineTotal: new Prisma.Decimal('0.0000'),
                returnedQuantity: new Prisma.Decimal('0.0000'),
                isGiftLine: true,
                sourcePromotionId: BigInt(gl.sourcePromotionId),
                sourcePromotionVersionId: BigInt(gl.sourcePromotionVersionId),
                promotionDiscountAmount: new Prisma.Decimal('0.0000'),
                manualDiscountAmount: new Prisma.Decimal('0.0000'),
              })),
            ],
          },
        },
        include: {
          lines: true,
        },
      });

      // Deduct physical stock via TransactionPostingEngine
      const stockResult = await transactionPostingEngine.postSalesIssue(
        {
          companyId: companyId.toString(),
          warehouseId: headerWarehouseId.toString(),
          salesInvoiceId: createdInvoice.id.toString(),
          invoiceNumber: createdInvoice.invoiceNumber,
          idempotencyKey: validated.idempotencyKey,
          actorEmployeeId: actorEmpId!.toString(),
          lines: [
            ...validated.items.map((item) => ({
              inventoryItemId: item.inventoryItemId,
              warehouseId: item.warehouseId || headerWarehouseId.toString(),
              locationId: item.locationId ?? null,
              batchId: item.batchId ?? null,
              quantity: formatDecimal4(item.quantity),
            })),
            ...giftInvoiceLines.map((gl) => ({
              inventoryItemId: gl.inventoryItemId,
              warehouseId: gl.warehouseId,
              locationId: null,
              batchId: null,
              quantity: formatDecimal4(gl.quantity),
              notes: `Gift from promo ${gl.sourcePromotionId}`,
            })),
          ],
        },
        tx
      );

      if (promoCalcResult && promoCalcResult.appliedPromotions.length > 0) {
        const persistedLinks = [
          ...lineCalcs.map((lc, i) => ({
            lineId: lc.lineId,
            salesInvoiceLineId: createdInvoice.lines[i]?.id.toString() ?? null,
            inventoryItemId: lc.item.inventoryItemId,
            quantity: formatDecimal4(lc.item.quantity),
            unitPriceBefore: formatDecimal4(lc.item.unitPrice),
            isGiftLine: false,
          })),
          ...giftInvoiceLines.map((gl, gi) => ({
            lineId: gl.lineId,
            salesInvoiceLineId: createdInvoice.lines[lineCalcs.length + gi]?.id.toString() ?? null,
            inventoryItemId: gl.inventoryItemId,
            quantity: formatDecimal4(gl.quantity),
            unitPriceBefore: '0.0000',
            isGiftLine: true,
            sourcePromotionId: gl.sourcePromotionId,
          })),
        ];

        await promotionApplicationService.persistApplicationsInTx(tx, {
          companyId: companyId.toString(),
          branchId: branch.id.toString(),
          channel: validated.channel ?? 'B2B_WHOLESALE',
          salesOrderId: validated.salesOrderId ?? null,
          salesInvoiceId: createdInvoice.id.toString(),
          customerId: customerId.toString(),
          cashierEmployeeId: actorEmpId?.toString() ?? null,
          idempotencyKey: validated.idempotencyKey,
          calculationResult: promoCalcResult,
          persistedLines: persistedLinks,
        });
      }

      const finalInvoice = await tx.salesInvoice.update({
        where: { id: createdInvoice.id },
        data: {
          inventoryTransactionId: BigInt(stockResult.transactionId),
        },
        include: {
          customer: true,
          branch: true,
          warehouse: true,
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
              warehouse: true,
            },
          },
          paymentAllocations: {
            include: { paymentTransaction: true },
          },
        },
      });

      // Update Customer currentBalance
      await tx.customer.update({
        where: { id: customerId },
        data: {
          currentBalance: new Prisma.Decimal(
            currentBalDec.plus(grandTotalDec).toFixed(4)
          ),
        },
      });

      await transactionPostingEngine.publishOutboxEvent(
        {
          eventType: 'sales.invoice.posted',
          aggregateType: 'SalesInvoice',
          aggregateId: finalInvoice.id.toString(),
          payload: {
            companyId: companyId.toString(),
            invoiceId: finalInvoice.id.toString(),
            invoiceNumber: finalInvoice.invoiceNumber,
            salesOrderId: validated.salesOrderId || null,
            totalAmount: docTotals.grandTotal,
            inventoryTransactionId: stockResult.transactionId,
          },
        },
        tx
      );

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: actorEmpId,
          eventType: 'SALES_INVOICE_POSTED',
          targetEntityType: 'SalesInvoice',
          targetEntityId: finalInvoice.id.toString(),
          newValues: {
            invoiceNumber: finalInvoice.invoiceNumber,
            grandTotal: docTotals.grandTotal,
            inventoryTransactionId: stockResult.transactionId,
          },
        },
        tx
      );

      return this.mapSalesInvoiceDTO(finalInvoice, false);
    };

    if (externalTx) {
      return await runInTx(externalTx);
    }
    return await prisma.$transaction(async (tx) => runInTx(tx));
  }

  /**
   * Get Sales Invoice by ID
   */
  async getSalesInvoiceById(invoiceId: string) {
    const invoice = await prisma.salesInvoice.findUnique({
      where: { id: BigInt(invoiceId) },
      include: {
        customer: true,
        branch: true,
        warehouse: true,
        salesOrder: true,
        lines: {
          include: {
            inventoryItem: {
              include: { productVariant: { include: { product: true } } },
            },
            warehouse: true,
            unitOfMeasure: true,
          },
        },
        paymentAllocations: {
          include: { paymentTransaction: true },
        },
        returns: true,
      },
    });
    if (!invoice) {
      throw new Error(`Sales Invoice #${invoiceId} not found.`);
    }
    return this.mapSalesInvoiceDTO(invoice, false);
  }

  /**
   * List Sales Invoices with filters
   */
  async listSalesInvoices(params: {
    companyId: string;
    branchId?: string;
    customerId?: string;
    status?: string;
    paymentStatus?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = params.page || 1;
    const pageSize = params.pageSize || 20;
    const where: Prisma.SalesInvoiceWhereInput = {
      companyId: BigInt(params.companyId),
      ...(params.branchId ? { branchId: BigInt(params.branchId) } : {}),
      ...(params.customerId ? { customerId: BigInt(params.customerId) } : {}),
      ...(params.status ? { status: params.status as any } : {}),
      ...(params.paymentStatus ? { paymentStatus: params.paymentStatus as any } : {}),
      ...(params.search
        ? {
            OR: [
              { invoiceNumber: { contains: params.search, mode: 'insensitive' } },
              { customer: { name: { contains: params.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.salesInvoice.count({ where }),
      prisma.salesInvoice.findMany({
        where,
        include: {
          customer: true,
          branch: true,
          warehouse: true,
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
              warehouse: true,
            },
          },
          paymentAllocations: {
            include: { paymentTransaction: true },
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
      items: rows.map((r) => this.mapSalesInvoiceDTO(r, false)),
    };
  }

  public mapSalesInvoiceDTO(inv: any, isIdempotentReplay = false) {
    return {
      id: inv.id.toString(),
      isIdempotentReplay,
      companyId: inv.companyId.toString(),
      branchId: inv.branchId.toString(),
      branchName: inv.branch?.name || '',
      warehouseId: inv.warehouseId.toString(),
      warehouseName: inv.warehouse?.name || '',
      salesOrderId: inv.salesOrderId ? inv.salesOrderId.toString() : null,
      customerId: inv.customerId ? inv.customerId.toString() : null,
      customerName: inv.customer?.name || 'Walk-In Customer',
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate.toISOString(),
      status: inv.status,
      paymentStatus: inv.paymentStatus,
      salesChannel: inv.salesChannel ?? null,
      salesChannelId: inv.salesChannelId ?? null,
      subtotal: formatDecimal4(inv.subtotal.toString()),
      discountAmount: formatDecimal4(inv.discountAmount.toString()),
      taxAmount: formatDecimal4(inv.taxAmount.toString()),
      grandTotal: formatDecimal4(inv.grandTotal.toString()),
      paidAmount: formatDecimal4(inv.paidAmount.toString()),
      outstandingAmount: formatDecimal4(inv.outstandingAmount.toString()),
      inventoryTransactionId: inv.inventoryTransactionId
        ? inv.inventoryTransactionId.toString()
        : null,
      postedAt: inv.postedAt ? inv.postedAt.toISOString() : null,
      lines: (inv.lines || []).map((l: any) => ({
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
        quantity: formatDecimal4(l.quantity.toString()),
        returnedQuantity: formatDecimal4(l.returnedQuantity.toString()),
        returnableQuantity: Decimal.max(
          0,
          toDecimal(l.quantity.toString()).minus(toDecimal(l.returnedQuantity.toString()))
        ).toFixed(4),
        unitOfMeasureId: l.unitOfMeasureId.toString(),
        unitPrice: formatDecimal4(l.unitPrice.toString()),
        discountAmount: formatDecimal4(l.discountAmount.toString()),
        taxAmount: formatDecimal4(l.taxAmount.toString()),
        lineTotal: formatDecimal4(l.lineTotal.toString()),
      })),
    };
  }
}

export const salesInvoiceService = new SalesInvoiceService();

