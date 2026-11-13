/**
 * POS Sales Checkout Service
 * Feature: 010-transactions-management (US1: T015)
 *
 * Executes atomic POS checkout within a single database transaction:
 * - Idempotency check by idempotency_key
 * - Document number generation via DocumentSequenceService
 * - SalesInvoice & SalesInvoiceLine creation
 * - Pessimistic row-locked stock deduction & ledger entry via TransactionPostingEngine
 * - Multi-tender PaymentTransaction & PaymentAllocation creation
 * - Store credit consumption (if STORE_CREDIT tender is used)
 * - POS Cash Drawer session movement (if CASH tender is used)
 * - Outbox event emission & thermal print payload construction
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
import { POSCheckoutRequestSchema, type POSCheckoutRequest } from '../schemas/pos.schema';
import {
  promotionCalculationService,
  type PromotionCalculationResult,
} from '@/modules/promotions/services/promotion-calculation.service';
import { promotionApplicationService } from '@/modules/promotions/services/promotion-application.service';
import { posPromotionService } from './pos-promotion.service';

export interface POSCheckoutResult {
  success: boolean;
  isIdempotentReplay?: boolean;
  invoiceId: string;
  invoiceNumber: string;
  inventoryTransactionId: string;
  status: 'POSTED';
  paymentStatus: 'PAID' | 'PARTIALLY_PAID';
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  paidAmount: string;
  changeDue: string;
  balanceDue: string;
  postedAt: string;
  paymentIds: string[];
  appliedPromotions?: Array<{
    promotionId: string;
    code: string;
    name: string;
    discountAmount: string;
    couponCode?: string | null;
  }>;
  promotionFallbackUsed?: boolean;
  printPayload: {
    receiptNumber: string;
    companyName: string;
    branchName: string;
    cashierName: string;
    terminalCode: string;
    date: string;
    lines: Array<{
      name: string;
      sku: string;
      qty: string;
      price: string;
      discount: string;
      tax: string;
      total: string;
    }>;
    subtotal: string;
    tax: string;
    discount: string;
    total: string;
    payments: Array<{
      method: string;
      amount: string;
    }>;
    changeDue: string;
    qrCodeData: string;
  };
}

export class PosSalesService {
  /**
   * Execute Atomic POS Checkout
   */
  async executeCheckout(
    requestInput: POSCheckoutRequest,
    actorEmployeeId?: string
  ): Promise<POSCheckoutResult> {
    const validated = POSCheckoutRequestSchema.parse(requestInput);

    // 1. Pre-check Idempotency outside lock for fast replay
    const existingInvoice = await prisma.salesInvoice.findUnique({
      where: { idempotencyKey: validated.idempotencyKey },
      include: {
        company: true,
        branch: true,
        posTerminal: true,
        cashierEmployee: true,
        lines: {
          include: {
            inventoryItem: {
              include: {
                productVariant: {
                  include: { product: true },
                },
              },
            },
          },
        },
        paymentAllocations: {
          include: { paymentTransaction: true },
        },
      },
    });

    if (existingInvoice) {
      return this.buildCheckoutResultFromExisting(existingInvoice, true);
    }

    // 2. Execute entire POS checkout inside a single ACID transaction
    return await prisma.$transaction(
      async (tx) => {
        // Re-verify idempotency inside transaction
        const insideExisting = await tx.salesInvoice.findUnique({
          where: { idempotencyKey: validated.idempotencyKey },
          include: {
            company: true,
            branch: true,
            posTerminal: true,
            cashierEmployee: true,
            lines: {
              include: {
                inventoryItem: {
                  include: {
                    productVariant: {
                      include: { product: true },
                    },
                  },
                },
              },
            },
            paymentAllocations: {
              include: { paymentTransaction: true },
            },
          },
        });

        if (insideExisting) {
          return this.buildCheckoutResultFromExisting(insideExisting, true);
        }

        // 3. Load and validate POS Terminal & Session
        const terminal = await tx.posTerminal.findUnique({
          where: { id: validated.posTerminalId },
          include: {
            company: true,
            branch: true,
            assignedWarehouse: true,
          },
        });

        if (!terminal || !terminal.isActive) {
          throw new Error(`POS Terminal #${validated.posTerminalId} is inactive or not found.`);
        }

        const session = await tx.posSession.findUnique({
          where: { id: BigInt(validated.posSessionId) },
          include: { cashierEmployee: true },
        });

        if (!session) {
          throw new Error(`POS Session #${validated.posSessionId} not found.`);
        }

        if (session.terminalId !== terminal.id) {
          throw new Error(
            `POS Session #${session.id.toString()} does not belong to terminal ${terminal.terminalCode}.`
          );
        }

        if (session.status !== 'OPEN') {
          throw new Error(
            `POS Session #${session.id.toString()} is ${session.status}. Checkout requires an OPEN session.`
          );
        }

        const companyId = terminal.companyId;
        const branchId = terminal.branchId;
        const warehouseId = terminal.assignedWarehouseId;
        const cashierEmpId = actorEmployeeId
          ? BigInt(actorEmployeeId)
          : session.cashierEmployeeId;

        // Resolve default currency if not explicitly passed
        let currencyId = validated.currencyId || terminal.company.defaultCurrencyId || undefined;
        if (!currencyId) {
          const fallbackCurrency = await tx.currency.findFirst({
            where: { isActive: true },
            orderBy: { id: 'asc' },
          });
          if (!fallbackCurrency) {
            throw new Error('No active currency configured in the system.');
          }
          currencyId = fallbackCurrency.id;
        }

        // 4. Load items, evaluate centralized promotions & manual discount governance
        const loadedItems: Array<{
          idx: number;
          lineId: string;
          itemInput: (typeof validated.items)[number];
          itemRecord: any;
        }> = [];

        for (let idx = 0; idx < validated.items.length; idx++) {
          const itemInput = validated.items[idx];
          const itemRecord = await tx.inventoryItem.findFirst({
            where: {
              id: BigInt(itemInput.inventoryItemId),
              companyId,
            },
            include: {
              productVariant: {
                include: { product: true },
              },
            },
          });

          if (!itemRecord) {
            throw new Error(`Inventory item #${itemInput.inventoryItemId} not found.`);
          }

          loadedItems.push({
            idx,
            lineId: `pos_line_${idx}`,
            itemInput,
            itemRecord,
          });
        }

        let promoCalcResult: PromotionCalculationResult | null = null;
        if (validated.applyPromotions !== false) {
          const customer = validated.customerId
            ? await tx.customer.findUnique({
                where: { id: BigInt(validated.customerId) },
                select: { customerGroupId: true },
              })
            : null;

          promoCalcResult = await promotionCalculationService.calculate({
            companyId: companyId.toString(),
            branchId: branchId.toString(),
            warehouseId: warehouseId.toString(),
            posTerminalId: terminal.id,
            channel: validated.channel ?? 'POS',
            customerId: validated.customerId ?? null,
            customerGroupId: customer?.customerGroupId
              ? customer.customerGroupId.toString()
              : null,
            couponCodes: validated.couponCodes ?? [],
            isSimulation: false,
            lines: loadedItems.map(({ lineId, itemInput, itemRecord }) => ({
              lineId,
              inventoryItemId: itemInput.inventoryItemId,
              productId: itemRecord.productVariant?.productId?.toString() ?? null,
              variantId: itemRecord.productVariantId?.toString() ?? null,
              categoryId: itemRecord.productVariant?.product?.categoryId?.toString() ?? null,
              brandId: itemRecord.productVariant?.product?.brandId?.toString() ?? null,
              quantity: itemInput.quantity,
              unitPrice: itemInput.unitPrice,
              lineSubtotal: toDecimal(itemInput.quantity)
                .times(toDecimal(itemInput.unitPrice))
                .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
                .toFixed(4),
            })),
          });
        }

        const totalManualDiscountDec = loadedItems.reduce(
          (acc, x) => acc.plus(toDecimal(x.itemInput.discountAmount)),
          new Decimal(0)
        );
        const grossSubtotalDec = loadedItems.reduce(
          (acc, x) =>
            acc.plus(toDecimal(x.itemInput.quantity).times(toDecimal(x.itemInput.unitPrice))),
          new Decimal(0)
        );

        if (totalManualDiscountDec.gt(0) && validated.applyPromotions !== false) {
          const authCheck = await posPromotionService.authorizeManualDiscount({
            companyId: companyId.toString(),
            branchId: branchId.toString(),
            cashierEmployeeId: cashierEmpId.toString(),
            approvedByEmployeeId: validated.approvedByEmployeeId ?? null,
            cartSubtotal: grossSubtotalDec.toFixed(4),
            manualDiscountAmount: totalManualDiscountDec.toFixed(4),
            appliedPromotionsCount: promoCalcResult?.appliedPromotions.length ?? 0,
          });
          if (!authCheck.allowed) {
            throw new Error(authCheck.reason || 'Manual discount is not authorized.');
          }
        }

        const computedLines: Array<{
          lineId: string;
          lineNumber: number;
          inventoryItemId: bigint;
          itemName: string;
          itemSku: string;
          quantity: Decimal;
          unitOfMeasureId: bigint;
          unitPrice: Decimal;
          discountAmount: Decimal;
          promotionDiscountAmount: Decimal;
          manualDiscountAmount: Decimal;
          taxAmount: Decimal;
          lineTotal: Decimal;
          unitCostSnapshot: Decimal;
          locationId: string | null;
          batchId: string | null;
          serialNumbers?: string[];
          notes?: string | null;
          priceListId?: bigint | null;
          priceListVersionId?: bigint | null;
          basePrice?: Decimal | null;
          priceSource?: string | null;
          pricingSnapshot?: any | null;
          manualPriceReason?: string | null;
          approvedByUserId?: bigint | null;
          isGiftLine: boolean;
          sourcePromotionId?: bigint | null;
          sourcePromotionVersionId?: bigint | null;
        }> = [];

        for (const { idx, lineId, itemInput, itemRecord } of loadedItems) {
          const promoAlloc = promoCalcResult?.lineAllocations.find(
            (la) => la.lineId === lineId
          );
          const promoDiscDec = toDecimal(promoAlloc?.discountAmount ?? '0');
          const manualDiscDec = toDecimal(itemInput.discountAmount ?? '0');
          const grossLineDec = toDecimal(itemInput.quantity).times(toDecimal(itemInput.unitPrice));
          const combinedDiscDec = Decimal.min(
            grossLineDec,
            promoDiscDec.plus(manualDiscDec)
          );

          const lineCalc = calculateTransactionLine({
            quantity: itemInput.quantity,
            unitPrice: itemInput.unitPrice,
            discountAmount: combinedDiscDec.toFixed(4),
            taxRatePercent: itemInput.taxRatePercent,
            taxAmount: itemInput.taxAmount,
          });

          const grossDec = toDecimal(lineCalc.grossAmount);
          const discountDec = toDecimal(lineCalc.discountAmount);
          const taxDec = toDecimal(lineCalc.taxAmount);
          const lineTotalDec = toDecimal(lineCalc.lineTotal);

          // Discount governance check for manual discount > 20%
          if (grossDec.greaterThan(0) && manualDiscDec.greaterThan(0)) {
            const discountRatio = manualDiscDec.dividedBy(grossDec);
            if (discountRatio.greaterThan(new Decimal('0.20'))) {
              if (!validated.approvedByEmployeeId) {
                throw new Error(
                  `Line ${idx + 1} discount exceeds 20% threshold and requires supervisor approval.`
                );
              }
              transactionAuditService.enforceSeparationOfDuties({
                creatorEmployeeId: cashierEmpId.toString(),
                approverEmployeeId: validated.approvedByEmployeeId,
                documentType: 'POS_DISCOUNT_OVERRIDE',
              });
            }
          }

          const latestLedgerCost = await tx.inventoryLedgerEntry.findFirst({
            where: {
              companyId,
              inventoryItemId: itemRecord.id,
              unitCost: { not: null },
            },
            orderBy: { id: 'desc' },
            select: { unitCost: true },
          });

          const costSnapshot = latestLedgerCost?.unitCost
            ? new Decimal(latestLedgerCost.unitCost.toString())
            : new Decimal(0);

          computedLines.push({
            lineId,
            lineNumber: idx + 1,
            inventoryItemId: itemRecord.id,
            itemName:
              itemRecord.productVariant?.product?.name ||
              itemRecord.productVariant?.variantName ||
              itemRecord.inventoryCode,
            itemSku: itemRecord.productVariant?.sku || itemRecord.inventoryCode,
            quantity: toDecimal(itemInput.quantity),
            unitOfMeasureId: BigInt(itemInput.unitOfMeasureId),
            unitPrice: toDecimal(itemInput.unitPrice),
            discountAmount: discountDec,
            promotionDiscountAmount: promoDiscDec,
            manualDiscountAmount: manualDiscDec,
            taxAmount: taxDec,
            lineTotal: lineTotalDec,
            unitCostSnapshot: costSnapshot,
            locationId: itemInput.locationId ?? null,
            batchId: itemInput.batchId ?? null,
            serialNumbers: itemInput.serialNumbers,
            notes: itemInput.notes,
            priceListId: itemInput.priceListId ? BigInt(itemInput.priceListId) : null,
            priceListVersionId: itemInput.priceListVersionId ? BigInt(itemInput.priceListVersionId) : null,
            basePrice: itemInput.basePrice ? toDecimal(itemInput.basePrice) : null,
            priceSource: itemInput.priceSource ?? null,
            pricingSnapshot: itemInput.pricingSnapshot ?? undefined,
            manualPriceReason: itemInput.manualPriceReason ?? null,
            approvedByUserId: itemInput.approvedByUserId ? BigInt(itemInput.approvedByUserId) : null,
            isGiftLine: false,
            sourcePromotionId: null,
            sourcePromotionVersionId: null,
          });
        }

        // Materialize Free Gift inventory lines (US6: T053)
        if (promoCalcResult && promoCalcResult.giftLines.length > 0) {
          for (const gift of promoCalcResult.giftLines) {
            if (!gift.giftInventoryItemId) continue;
            const giftQty = toDecimal(gift.giftQuantity);
            if (giftQty.lte(0)) continue;
            if (!gift.stockSufficient) {
              throw new Error(
                `Insufficient warehouse stock for promotional gift item #${gift.giftInventoryItemId}.`
              );
            }

            const giftItemRecord = await tx.inventoryItem.findFirst({
              where: { id: BigInt(gift.giftInventoryItemId), companyId },
              include: {
                productVariant: { include: { product: true } },
              },
            });
            if (!giftItemRecord) {
              throw new Error(`Promotional gift inventory item #${gift.giftInventoryItemId} not found.`);
            }

            const defaultUom =
              giftItemRecord.stockUomId ??
              (giftItemRecord as any).baseUnitId ??
              loadedItems[0]?.itemRecord.stockUomId ??
              loadedItems[0]?.itemInput.unitOfMeasureId ??
              '1';
            computedLines.push({
              lineId: `gift_${gift.promotionId}_${gift.giftInventoryItemId}_${computedLines.length}`,
              lineNumber: computedLines.length + 1,
              inventoryItemId: giftItemRecord.id,
              itemName: `${
                giftItemRecord.productVariant?.product?.name ||
                giftItemRecord.productVariant?.variantName ||
                giftItemRecord.inventoryCode
              } [FREE GIFT]`,
              itemSku: giftItemRecord.productVariant?.sku || giftItemRecord.inventoryCode,
              quantity: giftQty,
              unitOfMeasureId: BigInt(defaultUom),
              unitPrice: new Decimal(0),
              discountAmount: new Decimal(0),
              promotionDiscountAmount: new Decimal(0),
              manualDiscountAmount: new Decimal(0),
              taxAmount: new Decimal(0),
              lineTotal: new Decimal(0),
              unitCostSnapshot: new Decimal(0),
              locationId: null,
              batchId: null,
              notes: `Free gift from promo ${gift.promotionId}`,
              isGiftLine: true,
              sourcePromotionId: BigInt(gift.promotionId),
              sourcePromotionVersionId: BigInt(gift.promotionVersionId),
            });
          }
        }

        const docTotals = calculateDocumentTotals(
          computedLines.map((l) => ({
            grossAmount: l.quantity.times(l.unitPrice).toFixed(4),
            discountAmount: l.discountAmount.toFixed(4),
            taxAmount: l.taxAmount.toFixed(4),
            lineTotal: l.lineTotal.toFixed(4),
          }))
        );

        const subtotalDec = toDecimal(docTotals.subtotal);
        const discountTotalDec = toDecimal(docTotals.discountTotal);
        const taxTotalDec = toDecimal(docTotals.taxTotal);
        const grandTotalDec = toDecimal(docTotals.grandTotal);

        // 5. Validate Payments
        const totalTendered = validated.payments.reduce(
          (acc, p) => acc.plus(toDecimal(p.amount)),
          new Decimal(0)
        );

        if (totalTendered.lessThan(grandTotalDec) && !validated.allowPartialPayment) {
          throw new Error(
            `Insufficient payment tendered: invoice total is ${formatDecimal4(
              grandTotalDec
            )}, but only ${formatDecimal4(totalTendered)} was provided.`
          );
        }

        if (totalTendered.lessThan(grandTotalDec) && !validated.customerId) {
          throw new Error(
            'Partial payment on POS checkout requires a registered customer account.'
          );
        }

        const changeDue = Decimal.max(0, totalTendered.minus(grandTotalDec));
        const netPaidAmount = Decimal.min(totalTendered, grandTotalDec);
        const balanceDue = Decimal.max(0, grandTotalDec.minus(netPaidAmount));
        const paymentStatus = balanceDue.isZero() ? 'PAID' : 'PARTIALLY_PAID';

        // 6. Generate concurrency-safe Invoice Number
        const seqResult = await documentSequenceService.generateDocumentNumber(
          {
            companyId: companyId.toString(),
            branchId: branchId.toString(),
            terminalId: terminal.id,
            documentType: 'POS_INVOICE',
          },
          tx
        );

        const now = new Date();

        // 7. Create SalesInvoice & SalesInvoiceLines first so we have invoice.id for stock posting reference
        const createdInvoice = await tx.salesInvoice.create({
          data: {
            companyId,
            branchId,
            storeId: terminal.storeId,
            warehouseId,
            invoiceNumber: seqResult.documentNumber,
            status: 'POSTED',
            paymentStatus: paymentStatus as any,
            customerId: validated.customerId ? BigInt(validated.customerId) : null,
            posTerminalId: terminal.id,
            posSessionId: session.id,
            invoiceDate: now,
            currencyId,
            exchangeRate: new Prisma.Decimal(new Decimal(validated.exchangeRate).toFixed(6)),
            subtotal: new Prisma.Decimal(formatDecimal4(subtotalDec)),
            discountAmount: new Prisma.Decimal(formatDecimal4(discountTotalDec)),
            taxAmount: new Prisma.Decimal(formatDecimal4(taxTotalDec)),
            grandTotal: new Prisma.Decimal(formatDecimal4(grandTotalDec)),
            paidAmount: new Prisma.Decimal(formatDecimal4(netPaidAmount)),
            outstandingAmount: new Prisma.Decimal(formatDecimal4(balanceDue)),
            idempotencyKey: validated.idempotencyKey,
            cashierEmployeeId: cashierEmpId,
            notes: validated.notes ?? null,
            postedAt: now,
            lines: {
              create: computedLines.map((l) => ({
                inventoryItemId: l.inventoryItemId,
                warehouseId,
                locationId: l.locationId ? BigInt(l.locationId) : null,
                batchId: l.batchId ? BigInt(l.batchId) : null,
                quantity: new Prisma.Decimal(l.quantity.toFixed(4)),
                returnedQuantity: new Prisma.Decimal('0.0000'),
                unitOfMeasureId: l.unitOfMeasureId,
                unitPrice: new Prisma.Decimal(l.unitPrice.toFixed(4)),
                unitCostSnapshot: new Prisma.Decimal(l.unitCostSnapshot.toFixed(4)),
                discountAmount: new Prisma.Decimal(formatDecimal4(l.discountAmount)),
                taxAmount: new Prisma.Decimal(formatDecimal4(l.taxAmount)),
                lineTotal: new Prisma.Decimal(formatDecimal4(l.lineTotal)),
                priceListId: l.priceListId,
                priceListVersionId: l.priceListVersionId,
                basePrice: l.basePrice ? new Prisma.Decimal(l.basePrice.toFixed(4)) : null,
                priceSource: l.priceSource as any,
                pricingSnapshot: l.pricingSnapshot ?? undefined,
                manualPriceReason: l.manualPriceReason,
                approvedByUserId: l.approvedByUserId,
                isGiftLine: l.isGiftLine,
                sourcePromotionId: l.sourcePromotionId,
                sourcePromotionVersionId: l.sourcePromotionVersionId,
                promotionDiscountAmount: new Prisma.Decimal(formatDecimal4(l.promotionDiscountAmount)),
                manualDiscountAmount: new Prisma.Decimal(formatDecimal4(l.manualDiscountAmount)),
              })),
            },
          },
          include: {
            lines: true,
          },
        });

        // 8. Post Stock Deduction via TransactionPostingEngine (acquires FOR UPDATE locks on stock_balances)
        const stockPostResult = await transactionPostingEngine.postSalesIssue(
          {
            companyId: companyId.toString(),
            warehouseId: warehouseId.toString(),
            salesInvoiceId: createdInvoice.id.toString(),
            invoiceNumber: seqResult.documentNumber,
            idempotencyKey: validated.idempotencyKey,
            actorEmployeeId: cashierEmpId.toString(),
            lines: computedLines.map((l) => ({
              inventoryItemId: l.inventoryItemId.toString(),
              warehouseId: warehouseId.toString(),
              locationId: l.locationId,
              batchId: l.batchId,
              quantity: l.quantity.toFixed(4),
              unitCost: l.unitCostSnapshot.toFixed(4),
              serialNumbers: l.serialNumbers,
              notes: l.notes ?? undefined,
            })),
          },
          tx
        );

        // Link inventoryTransactionId on SalesInvoice
        await tx.salesInvoice.update({
          where: { id: createdInvoice.id },
          data: {
            inventoryTransactionId: BigInt(stockPostResult.transactionId),
          },
        });

        // 8b. Persist Promotion Applications, Redemptions & Outbox Events atomically
        if (promoCalcResult && promoCalcResult.appliedPromotions.length > 0) {
          await promotionApplicationService.persistApplicationsInTx(tx, {
            companyId: companyId.toString(),
            branchId: branchId.toString(),
            channel: validated.channel ?? 'POS',
            salesInvoiceId: createdInvoice.id.toString(),
            posTerminalId: terminal.id,
            customerId: validated.customerId ?? null,
            cashierEmployeeId: cashierEmpId.toString(),
            approvedByEmployeeId: validated.approvedByEmployeeId ?? null,
            isManualOverride: totalManualDiscountDec.gt(0),
            manualOverrideReason: validated.overrideReason ?? null,
            idempotencyKey: validated.idempotencyKey,
            calculationResult: promoCalcResult,
            persistedLines: computedLines.map((cl, i) => ({
              lineId: cl.lineId,
              salesInvoiceLineId: createdInvoice.lines[i]?.id.toString() ?? null,
              inventoryItemId: cl.inventoryItemId.toString(),
              quantity: cl.quantity.toFixed(4),
              unitPriceBefore: cl.unitPrice.toFixed(4),
              isGiftLine: cl.isGiftLine,
              sourcePromotionId: cl.sourcePromotionId?.toString() ?? null,
            })),
          });
        }

        // If balanceDue > 0 and customerId provided, increment customer.currentBalance
        if (balanceDue.greaterThan(0) && validated.customerId) {
          const customer = await tx.customer.findUniqueOrThrow({
            where: { id: BigInt(validated.customerId) },
          });
          const nextBal = new Decimal(customer.currentBalance.toString()).plus(balanceDue);
          await tx.customer.update({
            where: { id: customer.id },
            data: {
              currentBalance: new Prisma.Decimal(formatDecimal4(nextBal)),
            },
          });
        }

        // 9. Process Multi-Tender Payments & Allocations
        const paymentIds: string[] = [];
        let remainingInvoiceToAllocate = netPaidAmount;
        let totalNetCashReceived = new Decimal(0);
        let lastCashPaymentId: bigint | null = null;

        for (let pIdx = 0; pIdx < validated.payments.length; pIdx++) {
          const paymentInput = validated.payments[pIdx];
          const tenderedAmt = toDecimal(paymentInput.amount);
          const allocAmt = Decimal.min(remainingInvoiceToAllocate, tenderedAmt);
          remainingInvoiceToAllocate = Decimal.max(0, remainingInvoiceToAllocate.minus(allocAmt));

          if (allocAmt.lte(0)) continue;

          // If payment method is STORE_CREDIT, consume customer credits FIFO
          if (paymentInput.paymentMethod === 'STORE_CREDIT') {
            if (!validated.customerId) {
              throw new Error('Customer ID is required to pay with STORE_CREDIT.');
            }
            await this.consumeCustomerStoreCredit(
              tx,
              companyId,
              BigInt(validated.customerId),
              allocAmt
            );
          }

          const paySeq = await documentSequenceService.generateDocumentNumber(
            {
              companyId: companyId.toString(),
              branchId: branchId.toString(),
              terminalId: terminal.id,
              documentType: 'CUSTOMER_PAYMENT',
            },
            tx
          );

          const paymentTx = await tx.paymentTransaction.create({
            data: {
              companyId,
              branchId,
              paymentNumber: paySeq.documentNumber,
              paymentType: 'CUSTOMER_PAYMENT',
              paymentMethod: paymentInput.paymentMethod as any,
              status: 'COMPLETED',
              customerId: validated.customerId ? BigInt(validated.customerId) : null,
              posSessionId: session.id,
              currencyId,
              exchangeRate: new Prisma.Decimal(new Decimal(validated.exchangeRate).toFixed(6)),
              amount: new Prisma.Decimal(formatDecimal4(allocAmt)),
              paymentReference: paymentInput.paymentReference ?? null,
              idempotencyKey: `PAY-${validated.idempotencyKey}-${pIdx + 1}`,
              receivedByEmployeeId: cashierEmpId,
            },
          });

          paymentIds.push(paymentTx.id.toString());

          if (paymentInput.paymentMethod === 'CASH') {
            totalNetCashReceived = totalNetCashReceived.plus(allocAmt);
            lastCashPaymentId = paymentTx.id;
          }

          await tx.paymentAllocation.create({
            data: {
              paymentTransactionId: paymentTx.id,
              salesInvoiceId: createdInvoice.id,
              allocatedAmount: new Prisma.Decimal(formatDecimal4(allocAmt)),
            },
          });
        }

        // 10. Update POS Drawer Session if CASH was received + increment totalSales
        const currentTotalSales = new Decimal(session.totalSales.toString());
        const updatedTotalSales = currentTotalSales.plus(grandTotalDec);
        let updatedExpected = new Decimal(session.expectedCash.toString());

        if (totalNetCashReceived.greaterThan(0)) {
          await tx.posSessionCashMovement.create({
            data: {
              posSessionId: session.id,
              movementType: 'CASH_SALE',
              amount: new Prisma.Decimal(formatDecimal4(totalNetCashReceived)),
              paymentTransactionId: lastCashPaymentId,
              reason: `POS Sale ${seqResult.documentNumber}`,
              authorizedByEmployeeId: cashierEmpId,
            },
          });

          updatedExpected = updatedExpected.plus(totalNetCashReceived);
        }

        await tx.posSession.update({
          where: { id: session.id },
          data: {
            expectedCash: new Prisma.Decimal(formatDecimal4(updatedExpected)),
            totalSales: new Prisma.Decimal(formatDecimal4(updatedTotalSales)),
          },
        });

        // 11. Publish Outbox Events & Audit Log
        await transactionPostingEngine.publishOutboxEvent(
          {
            eventType: 'sales.invoice.posted',
            aggregateType: 'SalesInvoice',
            aggregateId: createdInvoice.id.toString(),
            payload: {
              companyId: companyId.toString(),
              invoiceId: createdInvoice.id.toString(),
              invoiceNumber: createdInvoice.invoiceNumber,
              invoiceType: 'POS',
              totalAmount: formatDecimal4(grandTotalDec),
              paidAmount: formatDecimal4(netPaidAmount),
              inventoryTransactionId: stockPostResult.transactionId,
            },
          },
          tx
        );

        await transactionPostingEngine.publishOutboxEvent(
          {
            eventType: 'payment.completed',
            aggregateType: 'SalesInvoice',
            aggregateId: createdInvoice.id.toString(),
            payload: {
              companyId: companyId.toString(),
              invoiceId: createdInvoice.id.toString(),
              paymentIds,
              amount: formatDecimal4(netPaidAmount),
            },
          },
          tx
        );

        await transactionAuditService.logEvent(
          {
            actorEmployeeId: cashierEmpId.toString(),
            eventType: 'POS_INVOICE_POSTED',
            targetEntityType: 'SalesInvoice',
            targetEntityId: createdInvoice.id.toString(),
            newValues: {
              invoiceNumber: createdInvoice.invoiceNumber,
              totalAmount: formatDecimal4(grandTotalDec),
              paidAmount: formatDecimal4(netPaidAmount),
              changeDue: formatDecimal4(changeDue),
              paymentIds,
            },
          },
          tx
        );

        const cashierName = session.cashierEmployee
          ? `${session.cashierEmployee.firstName} ${session.cashierEmployee.lastName}`.trim()
          : 'Cashier';

        return {
          success: true,
          isIdempotentReplay: false,
          invoiceId: createdInvoice.id.toString(),
          invoiceNumber: createdInvoice.invoiceNumber,
          inventoryTransactionId: stockPostResult.transactionId,
          status: 'POSTED',
          paymentStatus,
          subtotal: formatDecimal4(subtotalDec),
          discountAmount: formatDecimal4(discountTotalDec),
          taxAmount: formatDecimal4(taxTotalDec),
          totalAmount: formatDecimal4(grandTotalDec),
          paidAmount: formatDecimal4(netPaidAmount),
          changeDue: formatDecimal4(changeDue),
          balanceDue: formatDecimal4(balanceDue),
          postedAt: now.toISOString(),
          paymentIds,
          appliedPromotions: promoCalcResult?.appliedPromotions.map((p) => ({
            promotionId: p.promotionId,
            code: p.code,
            name: p.name,
            discountAmount: p.discountAmount,
            couponCode: p.couponCode ?? null,
          })) ?? [],
          promotionFallbackUsed: promoCalcResult?.fallbackUsed ?? false,
          printPayload: {
            receiptNumber: createdInvoice.invoiceNumber,
            companyName: terminal.company.commercialName || terminal.company.legalName,
            branchName: terminal.branch.name,
            cashierName,
            terminalCode: terminal.terminalCode,
            date: now.toISOString(),
            lines: computedLines.map((l) => ({
              name: l.itemName,
              sku: l.itemSku,
              qty: l.quantity.toFixed(4),
              price: l.unitPrice.toFixed(4),
              discount: formatDecimal4(l.discountAmount),
              tax: formatDecimal4(l.taxAmount),
              total: formatDecimal4(l.lineTotal),
            })),
            subtotal: formatDecimal4(subtotalDec),
            tax: formatDecimal4(taxTotalDec),
            discount: formatDecimal4(discountTotalDec),
            total: formatDecimal4(grandTotalDec),
            payments: validated.payments.map((p) => ({
              method: p.paymentMethod,
              amount: formatDecimal4(toDecimal(p.amount)),
            })),
            changeDue: formatDecimal4(changeDue),
            qrCodeData: `INV:${createdInvoice.invoiceNumber}|TOT:${formatDecimal4(
              grandTotalDec
            )}|DT:${now.toISOString()}`,
          },
        };
      },
      {
        maxWait: 10000,
        timeout: 30000,
      }
    );
  }

  /**
   * Consume customer store credit in FIFO order
   */
  private async consumeCustomerStoreCredit(
    tx: Prisma.TransactionClient,
    companyId: bigint,
    customerId: bigint,
    amountToConsume: Decimal
  ): Promise<void> {
    const credits = await tx.customerCredit.findMany({
      where: {
        companyId,
        customerId,
        status: { in: ['ACTIVE', 'AVAILABLE'] },
      },
      orderBy: { createdAt: 'asc' },
    });

    const totalAvail = credits.reduce(
      (acc, c) => acc.plus(new Decimal(c.remainingAmount.toString())),
      new Decimal(0)
    );

    if (totalAvail.lessThan(amountToConsume)) {
      throw new Error(
        `Insufficient store credit for customer #${customerId.toString()}: required ${formatDecimal4(
          amountToConsume
        )}, available ${formatDecimal4(totalAvail)}.`
      );
    }

    let remaining = amountToConsume;
    for (const credit of credits) {
      if (remaining.lte(0)) break;
      const creditRem = new Decimal(credit.remainingAmount.toString());
      if (creditRem.lte(0)) continue;

      const deduct = Decimal.min(remaining, creditRem);
      const nextRem = creditRem.minus(deduct);
      remaining = remaining.minus(deduct);

      await tx.customerCredit.update({
        where: { id: credit.id },
        data: {
          remainingAmount: new Prisma.Decimal(formatDecimal4(nextRem)),
          status: nextRem.isZero() ? 'CONSUMED' : 'ACTIVE',
        },
      });
    }
  }

  /**
   * Lookup products and live warehouse stock for POS grid/barcode scanner
   */
  async lookupProductsForPOS(params: {
    companyId: string;
    warehouseId: string;
    search?: string;
    categoryId?: string;
    limit?: number;
  }) {
    const companyId = BigInt(params.companyId);
    const warehouseId = BigInt(params.warehouseId);

    const items = await prisma.inventoryItem.findMany({
      where: {
        companyId,
        status: 'ACTIVE',
        ...(params.search
          ? {
              OR: [
                { inventoryCode: { contains: params.search, mode: 'insensitive' } },
                {
                  productVariant: {
                    OR: [
                      { sku: { contains: params.search, mode: 'insensitive' } },
                      { variantName: { contains: params.search, mode: 'insensitive' } },
                      {
                        barcodes: {
                          some: {
                            barcode: { contains: params.search, mode: 'insensitive' },
                          },
                        },
                      },
                      {
                        product: {
                          name: { contains: params.search, mode: 'insensitive' },
                        },
                      },
                    ],
                  },
                },
              ],
            }
          : {}),
        ...(params.categoryId
          ? {
              productVariant: {
                product: {
                  categoryId: BigInt(params.categoryId),
                },
              },
            }
          : {}),
      },
      include: {
        stockUom: true,
        productVariant: {
          include: {
            product: true,
            barcodes: {
              where: { isPrimary: true },
              take: 1,
            },
          },
        },
        stockBalances: {
          where: {
            warehouseId,
            stockStatus: 'AVAILABLE',
          },
        },
      },
      take: params.limit || 40,
      orderBy: { id: 'asc' },
    });

    return items.map((item) => {
      const onHand = item.stockBalances.reduce(
        (acc, b) => acc.plus(new Decimal(b.quantityOnHand.toString())),
        new Decimal(0)
      );
      const reserved = item.stockBalances.reduce(
        (acc, b) => acc.plus(new Decimal(b.quantityReserved.toString())),
        new Decimal(0)
      );
      const available = Decimal.max(0, onHand.minus(reserved));

      return {
        inventoryItemId: item.id.toString(),
        inventoryCode: item.inventoryCode,
        sku: item.productVariant?.sku || item.inventoryCode,
        barcode: item.productVariant?.barcodes?.[0]?.barcode || null,
        name:
          item.productVariant?.product?.name ||
          item.productVariant?.variantName ||
          item.inventoryCode,
        variantName: item.productVariant?.variantName || 'Default',
        unitOfMeasureId: item.stockUomId.toString(),
        unitSymbol: item.stockUom?.symbol || 'pc',
        unitPrice: '25.0000',
        quantityOnHand: onHand.toFixed(4),
        quantityReserved: reserved.toFixed(4),
        quantityAvailable: available.toFixed(4),
      };
    });
  }

  private buildCheckoutResultFromExisting(
    invoice: any,
    isIdempotentReplay: boolean
  ): POSCheckoutResult {
    const cashierName = invoice.cashierEmployee
      ? `${invoice.cashierEmployee.firstName} ${invoice.cashierEmployee.lastName}`.trim()
      : 'Cashier';

    const payments = (invoice.paymentAllocations || []).map((alloc: any) => ({
      method: alloc.paymentTransaction?.paymentMethod || 'CASH',
      amount: formatDecimal4(alloc.allocatedAmount?.toString() || '0'),
    }));

    return {
      success: true,
      isIdempotentReplay,
      invoiceId: invoice.id.toString(),
      invoiceNumber: invoice.invoiceNumber,
      inventoryTransactionId: invoice.inventoryTransactionId
        ? invoice.inventoryTransactionId.toString()
        : '',
      status: 'POSTED',
      paymentStatus: invoice.paymentStatus === 'PAID' ? 'PAID' : 'PARTIALLY_PAID',
      subtotal: formatDecimal4(invoice.subtotal.toString()),
      discountAmount: formatDecimal4(invoice.discountAmount.toString()),
      taxAmount: formatDecimal4(invoice.taxAmount.toString()),
      totalAmount: formatDecimal4(invoice.grandTotal.toString()),
      paidAmount: formatDecimal4(invoice.paidAmount.toString()),
      changeDue: '0.0000',
      balanceDue: formatDecimal4(invoice.outstandingAmount.toString()),
      postedAt: (invoice.postedAt || invoice.createdAt).toISOString(),
      paymentIds: (invoice.paymentAllocations || []).map((a: any) =>
        a.paymentTransactionId.toString()
      ),
      printPayload: {
        receiptNumber: invoice.invoiceNumber,
        companyName: invoice.company?.name || '',
        branchName: invoice.branch?.name || '',
        cashierName,
        terminalCode: invoice.posTerminal?.terminalCode || '',
        date: (invoice.postedAt || invoice.createdAt).toISOString(),
        lines: (invoice.lines || []).map((l: any) => ({
          name:
            l.inventoryItem?.productVariant?.product?.name ||
            l.inventoryItem?.inventoryCode ||
            'Item',
          sku: l.inventoryItem?.productVariant?.sku || l.inventoryItem?.inventoryCode || '',
          qty: new Decimal(l.quantity.toString()).toFixed(4),
          price: new Decimal(l.unitPrice.toString()).toFixed(4),
          discount: formatDecimal4(l.discountAmount.toString()),
          tax: formatDecimal4(l.taxAmount.toString()),
          total: formatDecimal4(l.lineTotal.toString()),
        })),
        subtotal: formatDecimal4(invoice.subtotal.toString()),
        tax: formatDecimal4(invoice.taxAmount.toString()),
        discount: formatDecimal4(invoice.discountAmount.toString()),
        total: formatDecimal4(invoice.grandTotal.toString()),
        payments,
        changeDue: '0.0000',
        qrCodeData: `INV:${invoice.invoiceNumber}|TOT:${formatDecimal4(
          invoice.grandTotal.toString()
        )}|DT:${(invoice.postedAt || invoice.createdAt).toISOString()}`,
      },
    };
  }
}

export const posSalesService = new PosSalesService();
