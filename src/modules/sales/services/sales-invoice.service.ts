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
  CreateAllocatedInvoiceRequestSchema,
  type CreateSalesInvoiceRequest,
  type CreateAllocatedInvoiceRequest,
} from '../schemas/sales.schema';
import {
  promotionCalculationService,
  type PromotionCalculationResult,
} from '@/modules/promotions/services/promotion-calculation.service';
import { promotionApplicationService } from '@/modules/promotions/services/promotion-application.service';
import { salesChannelExecutionService } from '@/modules/sales-channels/services/sales-channel-execution.service';
import { salesAuthService } from './sales-auth.service';
import { salesAuditService } from './sales-audit.service';
import { salesPolicyService } from './sales-policy.service';
import { salesCreditService } from './sales-credit.service';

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

      let hasOrderCreditOverride = false;
      if (validated.salesOrderId) {
        const orderIdBig = BigInt(validated.salesOrderId);
        const [approvedCreditOverride, overriddenHold] = await Promise.all([
          typeof tx.salesOrderApproval?.findFirst === 'function'
            ? tx.salesOrderApproval.findFirst({
                where: {
                  salesOrderId: orderIdBig,
                  approvalType: 'CREDIT_LIMIT_OVERRIDE',
                  status: 'APPROVED',
                },
              })
            : null,
          typeof tx.customerCreditHold?.findFirst === 'function'
            ? tx.customerCreditHold.findFirst({
                where: {
                  salesOrderId: orderIdBig,
                  status: 'OVERRIDDEN',
                },
              })
            : null,
        ]);
        hasOrderCreditOverride = Boolean(approvedCreditOverride || overriddenHold);
      }

      // Customer Credit Limit Governance Check (if creditLimit > 0 and no override)
      const creditLimitDec = toDecimal(customer.creditLimit.toString());
      const currentBalDec = toDecimal(customer.currentBalance.toString());
      if (
        !hasOrderCreditOverride &&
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
      let orderLinesByItemWh = new Map<string, any>();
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
            orderLinesByItemWh.set(
              `${sol.inventoryItemId.toString()}:${sol.warehouseId.toString()}`,
              sol
            );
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

      if (
        validated.salesOrderId &&
        typeof tx.salesInvoiceAllocation?.create === 'function' &&
        typeof tx.salesOrderLine?.update === 'function'
      ) {
        const salesOrderIdBig = BigInt(validated.salesOrderId);
        for (let i = 0; i < lineCalcs.length; i++) {
          const lc = lineCalcs[i];
          const invLine = createdInvoice.lines[i];
          if (!invLine) continue;
          const whKey = `${lc.item.inventoryItemId}:${lc.item.warehouseId || headerWarehouseId.toString()}`;
          const soLine =
            orderLinesByItemWh.get(whKey) ?? orderLinesMap.get(lc.item.inventoryItemId);
          if (!soLine) continue;

          await tx.salesInvoiceAllocation.create({
            data: {
              companyId,
              salesInvoiceId: createdInvoice.id,
              salesInvoiceLineId: invLine.id,
              salesOrderId: salesOrderIdBig,
              salesOrderLineId: soLine.id,
              salesFulfillmentId: null,
              allocatedQuantity: new Prisma.Decimal(formatDecimal4(lc.item.quantity)),
              unitPriceSnapshot: new Prisma.Decimal(formatDecimal4(lc.item.unitPrice)),
              lineTotalSnapshot: new Prisma.Decimal(lc.calc.lineTotal),
            },
          });

          await tx.salesOrderLine.update({
            where: { id: soLine.id },
            data: {
              invoicedQuantity: {
                increment: new Prisma.Decimal(formatDecimal4(lc.item.quantity)),
              },
            },
          });
        }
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
   * T041: Create an allocated DRAFT Sales Invoice linked to Sales Order lines
   * (supporting split/partial invoicing and preserving historical pricing/tax snapshots).
   * Does NOT deduct inventory (stock deduction happens solely on Goods Issue).
   */
  async createAllocatedInvoice(
    input: CreateAllocatedInvoiceRequest,
    actorEmployeeId?: string
  ) {
    const validated = CreateAllocatedInvoiceRequestSchema.parse(input);
    const orderIdBigInt = BigInt(validated.salesOrderId);

    // Pre-transaction auth evaluation prevents connection-pool starvation under concurrent $transaction load
    if (actorEmployeeId) {
      const orderScope = await prisma.salesOrder.findUnique({
        where: { id: orderIdBigInt },
        select: { companyId: true, branchId: true },
      });
      if (!orderScope) {
        throw new Error(`Sales Order #${validated.salesOrderId} not found.`);
      }
      await salesAuthService.assertAuthorized({
        companyId: orderScope.companyId,
        employeeId: actorEmployeeId,
        requiredPermission: 'sales.invoices.create',
        branchId: orderScope.branchId,
      });
    }

    return await prisma.$transaction(async (tx) => {
      // Idempotency check
      const existing = await tx.salesInvoice.findUnique({
        where: { idempotencyKey: validated.idempotencyKey },
        include: {
          customer: true,
          branch: true,
          warehouse: true,
          salesOrder: true,
          lines: {
            include: {
              inventoryItem: { include: { productVariant: { include: { product: true } } } },
              warehouse: true,
            },
          },
          allocations: true,
          paymentAllocations: { include: { paymentTransaction: true } },
        },
      });
      if (existing) {
        return this.mapSalesInvoiceDTO(existing, true);
      }

      // Lock order lines to prevent concurrent over-allocation
      await tx.$queryRaw`
        SELECT id FROM public.sales_order_lines
        WHERE sales_order_id = ${orderIdBigInt}
        FOR UPDATE
      `;

      const order = await tx.salesOrder.findUnique({
        where: { id: orderIdBigInt },
        include: {
          customer: true,
          branch: true,
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
            },
          },
          salesInvoices: {
            where: {
              status: { notIn: ['CANCELLED', 'REVERSED'] },
            },
            select: { id: true, invoiceNumber: true, status: true },
          },
        },
      });

      if (!order) {
        throw new Error(`Sales Order #${validated.salesOrderId} not found.`);
      }

      if (['DRAFT', 'PENDING_APPROVAL', 'CANCELLED'].includes(order.status)) {
        throw new Error(
          `Cannot create invoice for Sales Order ${order.orderNumber} in status ${order.status}. Order must be CONFIRMED or later.`
        );
      }

      const policy = await salesPolicyService.resolveEffectivePolicy(
        {
          companyId: order.companyId,
          salesChannelId: order.salesChannelId,
          salesTypeId: order.salesTypeId,
        },
        tx
      );

      if (!policy.allowMultipleInvoices && order.salesInvoices.length > 0) {
        throw new Error(
          `Multiple invoices per order are disabled by policy (${policy.policyName}). Existing invoice: ${order.salesInvoices[0].invoiceNumber}.`
        );
      }

      const actorEmpIdBigInt = actorEmployeeId
        ? BigInt(actorEmployeeId)
        : order.createdByEmployeeId;

      const orderLineMap = new Map(order.lines.map((l) => [l.id.toString(), l]));

      let subtotalDec = new Decimal(0);
      let discountTotalDec = new Decimal(0);
      let promoDiscountTotalDec = new Decimal(0);
      let manualDiscountTotalDec = new Decimal(0);
      let taxTotalDec = new Decimal(0);
      let grandTotalDec = new Decimal(0);

      const preparedLines: Array<{
        soLine: (typeof order.lines)[number];
        qtyDec: Decimal;
        unitPriceDec: Decimal;
        discountDec: Decimal;
        promoDiscDec: Decimal;
        manualDiscDec: Decimal;
        taxDec: Decimal;
        lineTotalDec: Decimal;
        salesFulfillmentId: bigint | null;
        unitOfMeasureId: bigint;
      }> = [];

      const invoiceFulfillmentId = validated.salesFulfillmentId
        ? BigInt(validated.salesFulfillmentId)
        : null;

      for (const reqLine of validated.lines) {
        const soLine = orderLineMap.get(reqLine.salesOrderLineId);
        if (!soLine) {
          throw new Error(
            `Sales Order Line #${reqLine.salesOrderLineId} does not belong to Sales Order ${order.orderNumber}.`
          );
        }

        const qtyDec = toDecimal(reqLine.quantityToInvoice);
        if (qtyDec.lte(0)) {
          throw new Error(`Invoice quantity must be greater than zero for line #${soLine.id}.`);
        }

        const orderedQtyDec = toDecimal(soLine.orderedQuantity.toString());
        const invoicedQtyDec = toDecimal(soLine.invoicedQuantity.toString());
        const remainingToInvoiceDec = orderedQtyDec.minus(invoicedQtyDec);

        if (qtyDec.gt(remainingToInvoiceDec)) {
          throw new Error(
            `Over-invoicing prevented on Order Line #${soLine.id}: remaining uninvoiced is ${remainingToInvoiceDec.toFixed(4)}, requested ${qtyDec.toFixed(4)}.`
          );
        }

        const unitPriceDec = toDecimal(soLine.unitPrice.toString());
        const lineGrossDec = qtyDec.mul(unitPriceDec);

        const ratioDec = orderedQtyDec.gt(0)
          ? qtyDec.div(orderedQtyDec)
          : new Decimal(1);

        const linePromoTotalDec = toDecimal(soLine.promotionDiscountAmount.toString());
        const lineManualTotalDec = toDecimal(soLine.manualDiscountAmount.toString());
        const discountPctDec = toDecimal(soLine.discountPercent.toString());

        let promoDiscDec = linePromoTotalDec.mul(ratioDec);
        let manualDiscDec = lineManualTotalDec.mul(ratioDec);
        let discountDec = promoDiscDec.plus(manualDiscDec);

        if (discountDec.eq(0) && discountPctDec.gt(0)) {
          discountDec = lineGrossDec.mul(discountPctDec).div(100);
          manualDiscDec = discountDec;
        }

        const netAfterDiscDec = Decimal.max(0, lineGrossDec.minus(discountDec));
        const taxRateDec = toDecimal(soLine.taxRate.toString());
        const taxDec = netAfterDiscDec.mul(taxRateDec).div(100);
        const lineTotalDec = netAfterDiscDec.plus(taxDec);

        const unitOfMeasureId =
          soLine.unitOfMeasureId ??
          soLine.inventoryItem.stockUomId ??
          soLine.inventoryItem.productVariant.baseUomId ??
          BigInt(1);

        subtotalDec = subtotalDec.plus(lineGrossDec);
        discountTotalDec = discountTotalDec.plus(discountDec);
        promoDiscountTotalDec = promoDiscountTotalDec.plus(promoDiscDec);
        manualDiscountTotalDec = manualDiscountTotalDec.plus(manualDiscDec);
        taxTotalDec = taxTotalDec.plus(taxDec);
        grandTotalDec = grandTotalDec.plus(lineTotalDec);

        preparedLines.push({
          soLine,
          qtyDec,
          unitPriceDec,
          discountDec,
          promoDiscDec,
          manualDiscDec,
          taxDec,
          lineTotalDec,
          salesFulfillmentId: reqLine.salesFulfillmentId
            ? BigInt(reqLine.salesFulfillmentId)
            : invoiceFulfillmentId,
          unitOfMeasureId,
        });
      }

      const headerWarehouseId = preparedLines[0].soLine.warehouseId;
      const invoiceDate = validated.invoiceDate
        ? new Date(validated.invoiceDate)
        : new Date();
      const dueDate = validated.dueDate
        ? new Date(validated.dueDate)
        : new Date(
            invoiceDate.getTime() +
              (policy.defaultPaymentTermsDays || 0) * 24 * 60 * 60 * 1000
          );

      const seq = await documentSequenceService.generateDocumentNumber(
        {
          companyId: order.companyId.toString(),
          branchId: order.branchId.toString(),
          documentType: 'SALES_INVOICE',
        },
        tx
      );

      const createdInvoice = await tx.salesInvoice.create({
        data: {
          companyId: order.companyId,
          branchId: order.branchId,
          warehouseId: headerWarehouseId,
          salesOrderId: order.id,
          salesChannel: order.salesChannel,
          salesChannelId: order.salesChannelId,
          customerId: order.customerId,
          invoiceNumber: seq.documentNumber,
          invoiceDate,
          dueDate,
          status: 'DRAFT',
          paymentStatus: 'UNPAID',
          currencyId: order.currencyId,
          exchangeRate: order.exchangeRate,
          subtotal: new Prisma.Decimal(subtotalDec.toFixed(4)),
          discountAmount: new Prisma.Decimal(discountTotalDec.toFixed(4)),
          promotionDiscountTotal: new Prisma.Decimal(promoDiscountTotalDec.toFixed(4)),
          couponDiscountTotal: new Prisma.Decimal('0.0000'),
          manualDiscountTotal: new Prisma.Decimal(manualDiscountTotalDec.toFixed(4)),
          promotionFallbackUsed: order.promotionFallbackUsed,
          taxAmount: new Prisma.Decimal(taxTotalDec.toFixed(4)),
          grandTotal: new Prisma.Decimal(grandTotalDec.toFixed(4)),
          paidAmount: new Prisma.Decimal('0.0000'),
          outstandingAmount: new Prisma.Decimal(grandTotalDec.toFixed(4)),
          idempotencyKey: validated.idempotencyKey,
          cashierEmployeeId: actorEmpIdBigInt,
          notes: validated.notes ?? null,
          lines: {
            create: preparedLines.map((pl) => ({
              inventoryItemId: pl.soLine.inventoryItemId,
              warehouseId: pl.soLine.warehouseId,
              quantity: new Prisma.Decimal(pl.qtyDec.toFixed(4)),
              unitOfMeasureId: pl.unitOfMeasureId,
              unitPrice: new Prisma.Decimal(pl.unitPriceDec.toFixed(4)),
              unitCostSnapshot: new Prisma.Decimal('0.0000'),
              discountAmount: new Prisma.Decimal(pl.discountDec.toFixed(4)),
              taxAmount: new Prisma.Decimal(pl.taxDec.toFixed(4)),
              lineTotal: new Prisma.Decimal(pl.lineTotalDec.toFixed(4)),
              returnedQuantity: new Prisma.Decimal('0.0000'),
              priceListId: pl.soLine.priceListId,
              priceListVersionId: pl.soLine.priceListVersionId,
              originalUnitPrice: pl.soLine.originalUnitPrice,
              pricingSnapshot:
                pl.soLine.pricingSnapshot === null
                  ? undefined
                  : (pl.soLine.pricingSnapshot as Prisma.InputJsonValue),
              isGiftLine: pl.soLine.isGiftLine,
              sourcePromotionId: pl.soLine.sourcePromotionId,
              sourcePromotionVersionId: pl.soLine.sourcePromotionVersionId,
              promotionDiscountAmount: new Prisma.Decimal(pl.promoDiscDec.toFixed(4)),
              manualDiscountAmount: new Prisma.Decimal(pl.manualDiscDec.toFixed(4)),
            })),
          },
        },
        include: {
          lines: true,
        },
      });

      // Link allocations and increment invoicedQuantity on SalesOrderLine
      for (let i = 0; i < preparedLines.length; i++) {
        const pl = preparedLines[i];
        const invLine = createdInvoice.lines[i];
        await tx.salesInvoiceAllocation.create({
          data: {
            companyId: order.companyId,
            salesInvoiceId: createdInvoice.id,
            salesInvoiceLineId: invLine.id,
            salesOrderId: order.id,
            salesOrderLineId: pl.soLine.id,
            salesFulfillmentId: pl.salesFulfillmentId,
            allocatedQuantity: new Prisma.Decimal(pl.qtyDec.toFixed(4)),
            unitPriceSnapshot: new Prisma.Decimal(pl.unitPriceDec.toFixed(4)),
            lineTotalSnapshot: new Prisma.Decimal(pl.lineTotalDec.toFixed(4)),
          },
        });

        await tx.salesOrderLine.update({
          where: { id: pl.soLine.id },
          data: {
            invoicedQuantity: {
              increment: new Prisma.Decimal(pl.qtyDec.toFixed(4)),
            },
          },
        });
      }

      await salesAuditService.recordInTx(tx, {
        companyId: order.companyId,
        entityName: 'SalesInvoice',
        entityId: createdInvoice.id,
        action: 'CREATE',
        employeeId: actorEmpIdBigInt,
        newState: {
          invoiceNumber: createdInvoice.invoiceNumber,
          salesOrderId: order.id.toString(),
          status: 'DRAFT',
          grandTotal: grandTotalDec.toFixed(4),
          lineCount: preparedLines.length,
        },
      });

      const hydrated = await tx.salesInvoice.findUniqueOrThrow({
        where: { id: createdInvoice.id },
        include: {
          customer: true,
          branch: true,
          warehouse: true,
          salesOrder: true,
          lines: {
            include: {
              inventoryItem: { include: { productVariant: { include: { product: true } } } },
              warehouse: true,
            },
          },
          allocations: true,
          paymentAllocations: { include: { paymentTransaction: true } },
        },
      });

      return this.mapSalesInvoiceDTO(hydrated, false);
    }, { maxWait: 10000, timeout: 15000 });
  }

  /**
   * T042: Issue / Post a DRAFT Sales Invoice (transition DRAFT -> POSTED)
   * Enforces idempotency if already POSTED, increments customer AR balance,
   * sets postedAt, writes SalesAuditLog, and emits `sales.invoice.issued`.
   */
  async issueInvoice(invoiceId: string, actorEmployeeId?: string) {
    return await prisma.$transaction(async (tx) => {
      const idBigInt = BigInt(invoiceId);
      await tx.$queryRaw`
        SELECT id FROM public.sales_invoices WHERE id = ${idBigInt} FOR UPDATE
      `;

      const existing = await tx.salesInvoice.findUnique({
        where: { id: idBigInt },
        include: {
          customer: true,
          branch: true,
          warehouse: true,
          salesOrder: true,
          lines: {
            include: {
              inventoryItem: { include: { productVariant: { include: { product: true } } } },
              warehouse: true,
            },
          },
          allocations: true,
          paymentAllocations: { include: { paymentTransaction: true } },
        },
      });

      if (!existing) {
        throw new Error(`Sales Invoice #${invoiceId} not found.`);
      }

      if (actorEmployeeId) {
        await salesAuthService.assertAuthorized({
          companyId: existing.companyId,
          employeeId: actorEmployeeId,
          requiredPermission: 'sales.invoices.issue',
          branchId: existing.branchId,
        });
      }

      if (existing.status === 'POSTED') {
        return this.mapSalesInvoiceDTO(existing, true);
      }

      if (existing.status !== 'DRAFT') {
        throw new Error(
          `Cannot issue invoice ${existing.invoiceNumber} because status is ${existing.status}. Only DRAFT invoices can be issued.`
        );
      }

      if (existing.customerId) {
        const policy = existing.salesOrder
          ? await salesPolicyService.resolveEffectivePolicy(
              {
                companyId: existing.companyId,
                salesChannelId: existing.salesOrder.salesChannelId,
                salesTypeId: existing.salesOrder.salesTypeId,
              },
              tx
            )
          : null;

        let hasCreditOverride = false;
        if (existing.salesOrderId) {
          const [approvedCreditOverride, overriddenHold] = await Promise.all([
            typeof tx.salesOrderApproval?.findFirst === 'function'
              ? tx.salesOrderApproval.findFirst({
                  where: {
                    salesOrderId: existing.salesOrderId,
                    approvalType: 'CREDIT_LIMIT_OVERRIDE',
                    status: 'APPROVED',
                  },
                })
              : null,
            typeof tx.customerCreditHold?.findFirst === 'function'
              ? tx.customerCreditHold.findFirst({
                  where: {
                    salesOrderId: existing.salesOrderId,
                    status: 'OVERRIDDEN',
                  },
                })
              : null,
          ]);
          hasCreditOverride = Boolean(approvedCreditOverride || overriddenHold);
        }

        if (!hasCreditOverride && policy?.salesTypeCode !== 'CASH') {
          const exposure = await salesCreditService.calculateCreditExposure(
            existing.companyId,
            existing.customerId,
            tx,
            existing.salesOrderId
          );
          const limitDec = new Decimal(exposure.creditLimit);
          const invoiceTotalDec = new Decimal(existing.grandTotal.toString());
          const projectedDec = new Decimal(exposure.totalExposure).plus(invoiceTotalDec);

          if (exposure.isCreditHold || existing.salesOrder?.isCreditHold) {
            throw new Error(
              `CREDIT_HOLD: Cannot issue invoice ${existing.invoiceNumber} — customer or order is on Credit Hold (${exposure.creditHoldReason ?? existing.salesOrder?.creditHoldReason ?? 'Manual hold'}). Manager credit override required.`
            );
          }

          if ((policy?.requiresCreditCheck || limitDec.gt(0)) && projectedDec.gt(limitDec)) {
            throw new Error(
              `CREDIT_LIMIT_EXCEEDED: Cannot issue invoice ${existing.invoiceNumber} (${invoiceTotalDec.toFixed(2)}) — projected credit exposure ${projectedDec.toFixed(2)} exceeds customer credit limit ${limitDec.toFixed(2)}. Create a partial invoice within limit or obtain a Credit Limit Override.`
            );
          }
        }
      }

      const postedAt = new Date();
      const updated = await tx.salesInvoice.update({
        where: { id: existing.id },
        data: {
          status: 'POSTED',
          postedAt,
        },
        include: {
          customer: true,
          branch: true,
          warehouse: true,
          salesOrder: true,
          lines: {
            include: {
              inventoryItem: { include: { productVariant: { include: { product: true } } } },
              warehouse: true,
            },
          },
          allocations: true,
          paymentAllocations: { include: { paymentTransaction: true } },
        },
      });

      if (existing.customerId) {
        await tx.customer.update({
          where: { id: existing.customerId },
          data: {
            currentBalance: {
              increment: existing.outstandingAmount,
            },
          },
        });
      }

      await salesAuditService.recordInTx(tx, {
        companyId: existing.companyId,
        entityName: 'SalesInvoice',
        entityId: existing.id,
        action: 'ISSUE',
        employeeId: actorEmployeeId ?? existing.cashierEmployeeId,
        previousState: { status: existing.status, postedAt: null },
        newState: { status: 'POSTED', postedAt: postedAt.toISOString() },
        domainEvent: {
          eventType: 'sales.invoice.issued',
          aggregateType: 'SalesInvoice',
          aggregateId: existing.id.toString(),
          payload: {
            companyId: existing.companyId.toString(),
            branchId: existing.branchId.toString(),
            salesInvoiceId: existing.id.toString(),
            invoiceNumber: existing.invoiceNumber,
            salesOrderId: existing.salesOrderId ? existing.salesOrderId.toString() : null,
            customerId: existing.customerId ? existing.customerId.toString() : null,
            status: 'POSTED',
            grandTotal: formatDecimal4(existing.grandTotal.toString()),
            actorEmployeeId: String(actorEmployeeId ?? existing.cashierEmployeeId),
          },
        },
      });

      return this.mapSalesInvoiceDTO(updated, false);
    });
  }

  /**
   * T043: Void / Reverse a Sales Invoice without mutating historical financial figures
   * on a POSTED invoice (enforced by DB trigger `trg_prevent_posted_invoice_mutation`).
   * For POSTED invoices: creates a Credit Note reversal record, marks original invoice REVERSED,
   * reverses customer AR balance, releases allocated quantities if un-paid, and emits `sales.invoice.voided`.
   */
  async voidInvoice(invoiceId: string, reason: string, actorEmployeeId?: string) {
    if (!reason || reason.trim().length < 3) {
      throw new Error('Void reason (minimum 3 characters) is required.');
    }

    return await prisma.$transaction(async (tx) => {
      const idBigInt = BigInt(invoiceId);
      await tx.$queryRaw`
        SELECT id FROM public.sales_invoices WHERE id = ${idBigInt} FOR UPDATE
      `;

      const existing = await tx.salesInvoice.findUnique({
        where: { id: idBigInt },
        include: {
          customer: true,
          branch: true,
          warehouse: true,
          salesOrder: true,
          lines: {
            include: {
              inventoryItem: { include: { productVariant: { include: { product: true } } } },
              warehouse: true,
            },
          },
          allocations: true,
          paymentAllocations: { include: { paymentTransaction: true } },
        },
      });

      if (!existing) {
        throw new Error(`Sales Invoice #${invoiceId} not found.`);
      }

      if (actorEmployeeId) {
        await salesAuthService.assertAuthorized({
          companyId: existing.companyId,
          employeeId: actorEmployeeId,
          requiredPermission: 'sales.invoices.void',
          branchId: existing.branchId,
        });
      }

      if (existing.status === 'CANCELLED' || existing.status === 'REVERSED') {
        throw new Error(`Sales Invoice ${existing.invoiceNumber} is already ${existing.status}.`);
      }

      const paidAmountDec = toDecimal(existing.paidAmount.toString());
      if (paidAmountDec.gt(0)) {
        throw new Error(
          `Cannot void invoice ${existing.invoiceNumber} because ${paidAmountDec.toFixed(4)} has already been paid. Process a refund/return instead.`
        );
      }

      const wasPosted = existing.status === 'POSTED';
      const targetStatus = wasPosted ? 'REVERSED' : 'CANCELLED';

      // Snapshot and release allocations so un-invoiced order quantities can be re-billed
      const allocationSnapshot = existing.allocations.map((alloc) => ({
        id: alloc.id.toString(),
        salesOrderId: alloc.salesOrderId.toString(),
        salesOrderLineId: alloc.salesOrderLineId.toString(),
        allocatedQuantity: formatDecimal4(alloc.allocatedQuantity.toString()),
      }));

      for (const alloc of existing.allocations) {
        await tx.salesOrderLine.update({
          where: { id: alloc.salesOrderLineId },
          data: {
            invoicedQuantity: {
              decrement: alloc.allocatedQuantity,
            },
          },
        });
      }

      if (existing.allocations.length > 0) {
        await tx.salesInvoiceAllocation.deleteMany({
          where: { salesInvoiceId: existing.id },
        });
      }

      let creditNoteNumber: string | null = null;
      let creditNoteId: string | null = null;

      if (wasPosted) {
        // Generate formal Credit Note reversal document without altering original financial totals
        const cnSeq = await documentSequenceService.generateDocumentNumber(
          {
            companyId: existing.companyId.toString(),
            branchId: existing.branchId.toString(),
            documentType: 'SALES_INVOICE',
          },
          tx
        );

        const actorIdBigInt = actorEmployeeId
          ? BigInt(actorEmployeeId)
          : existing.cashierEmployeeId;

        const cn = await tx.salesInvoice.create({
          data: {
            companyId: existing.companyId,
            branchId: existing.branchId,
            storeId: existing.storeId,
            warehouseId: existing.warehouseId,
            salesOrderId: existing.salesOrderId,
            customerId: existing.customerId,
            invoiceNumber: `CN-${cnSeq.documentNumber}`,
            invoiceDate: new Date(),
            status: 'REVERSED',
            paymentStatus: 'REFUNDED',
            currencyId: existing.currencyId,
            exchangeRate: existing.exchangeRate,
            subtotal: existing.subtotal,
            discountAmount: existing.discountAmount,
            promotionDiscountTotal: existing.promotionDiscountTotal,
            couponDiscountTotal: existing.couponDiscountTotal,
            manualDiscountTotal: existing.manualDiscountTotal,
            salesChannel: existing.salesChannel,
            salesChannelId: existing.salesChannelId,
            taxAmount: existing.taxAmount,
            grandTotal: existing.grandTotal,
            paidAmount: new Prisma.Decimal('0.0000'),
            outstandingAmount: new Prisma.Decimal('0.0000'),
            cashierEmployeeId: actorIdBigInt,
            notes: `Credit Note reversal for ${existing.invoiceNumber}: ${reason}`,
            postedAt: new Date(),
            lines: {
              create: existing.lines.map((l) => ({
                inventoryItemId: l.inventoryItemId,
                warehouseId: l.warehouseId,
                locationId: l.locationId,
                batchId: l.batchId,
                quantity: l.quantity,
                unitOfMeasureId: l.unitOfMeasureId,
                unitPrice: l.unitPrice,
                unitCostSnapshot: l.unitCostSnapshot,
                discountAmount: l.discountAmount,
                taxAmount: l.taxAmount,
                lineTotal: l.lineTotal,
                returnedQuantity: new Prisma.Decimal('0.0000'),
                priceListId: l.priceListId,
                priceListVersionId: l.priceListVersionId,
                originalUnitPrice: l.originalUnitPrice,
                pricingSnapshot:
                  l.pricingSnapshot === null
                    ? undefined
                    : (l.pricingSnapshot as Prisma.InputJsonValue),
                isGiftLine: l.isGiftLine,
              })),
            },
          },
        });
        creditNoteNumber = cn.invoiceNumber;
        creditNoteId = cn.id.toString();

        if (existing.customerId) {
          await tx.customer.update({
            where: { id: existing.customerId },
            data: {
              currentBalance: {
                decrement: existing.outstandingAmount,
              },
            },
          });
        }
      }

      // Only update status, outstandingAmount, and notes (allowed by trg_prevent_posted_invoice_mutation)
      const updated = await tx.salesInvoice.update({
        where: { id: existing.id },
        data: {
          status: targetStatus,
          outstandingAmount: new Prisma.Decimal('0.0000'),
          notes: existing.notes
            ? `${existing.notes}\n[VOIDED: ${reason}]`
            : `[VOIDED: ${reason}]`,
        },
        include: {
          customer: true,
          branch: true,
          warehouse: true,
          salesOrder: true,
          lines: {
            include: {
              inventoryItem: { include: { productVariant: { include: { product: true } } } },
              warehouse: true,
            },
          },
          allocations: true,
          paymentAllocations: { include: { paymentTransaction: true } },
        },
      });

      await salesAuditService.recordInTx(tx, {
        companyId: existing.companyId,
        entityName: 'SalesInvoice',
        entityId: existing.id,
        action: 'VOID',
        employeeId: actorEmployeeId ?? existing.cashierEmployeeId,
        previousState: {
          status: existing.status,
          outstandingAmount: formatDecimal4(existing.outstandingAmount.toString()),
          releasedAllocations: allocationSnapshot,
        },
        newState: {
          status: targetStatus,
          reason,
          creditNoteId,
          creditNoteNumber,
        },
        domainEvent: {
          eventType: 'sales.invoice.voided',
          aggregateType: 'SalesInvoice',
          aggregateId: existing.id.toString(),
          payload: {
            companyId: existing.companyId.toString(),
            branchId: existing.branchId.toString(),
            salesInvoiceId: existing.id.toString(),
            invoiceNumber: existing.invoiceNumber,
            salesOrderId: existing.salesOrderId ? existing.salesOrderId.toString() : null,
            customerId: existing.customerId ? existing.customerId.toString() : null,
            status: targetStatus,
            grandTotal: formatDecimal4(existing.grandTotal.toString()),
            actorEmployeeId: String(actorEmployeeId ?? existing.cashierEmployeeId),
          },
        },
      });

      return {
        ...this.mapSalesInvoiceDTO(updated, false),
        creditNoteId,
        creditNoteNumber,
      };
    });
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
        allocations: true,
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
    salesOrderId?: string;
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
      ...(params.salesOrderId ? { salesOrderId: BigInt(params.salesOrderId) } : {}),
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
          salesOrder: true,
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
              warehouse: true,
            },
          },
          allocations: true,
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
      salesOrderNumber: inv.salesOrder?.orderNumber ?? null,
      customerId: inv.customerId ? inv.customerId.toString() : null,
      customerName: inv.customer?.name || 'Walk-In Customer',
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate.toISOString(),
      dueDate: inv.dueDate ? inv.dueDate.toISOString() : null,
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
      notes: inv.notes ?? null,
      inventoryTransactionId: inv.inventoryTransactionId
        ? inv.inventoryTransactionId.toString()
        : null,
      postedAt: inv.postedAt ? inv.postedAt.toISOString() : null,
      paymentAllocations: (inv.paymentAllocations || []).map((pa: any) => ({
        id: pa.id.toString(),
        paymentTransactionId: pa.paymentTransactionId.toString(),
        paymentNumber: pa.paymentTransaction?.paymentNumber || `PAY-${pa.paymentTransactionId}`,
        paymentMethod: pa.paymentTransaction?.paymentMethod || 'OTHER',
        paymentReference: pa.paymentTransaction?.paymentReference || null,
        allocatedAmount: formatDecimal4(pa.allocatedAmount.toString()),
        allocatedAt: (pa.allocatedAt || new Date()).toISOString(),
      })),
      allocations: (inv.allocations || []).map((a: any) => ({
        id: a.id.toString(),
        salesOrderId: a.salesOrderId.toString(),
        salesOrderLineId: a.salesOrderLineId.toString(),
        salesInvoiceLineId: a.salesInvoiceLineId.toString(),
        salesFulfillmentId: a.salesFulfillmentId ? a.salesFulfillmentId.toString() : null,
        allocatedQuantity: formatDecimal4(a.allocatedQuantity.toString()),
        unitPriceSnapshot: formatDecimal4(a.unitPriceSnapshot.toString()),
        lineTotalSnapshot: formatDecimal4(a.lineTotalSnapshot.toString()),
      })),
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
        pricingSnapshot: l.pricingSnapshot ?? null,
      })),
    };
  }
}

export const salesInvoiceService = new SalesInvoiceService();

