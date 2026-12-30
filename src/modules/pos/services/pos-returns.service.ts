/**
 * POS Returns & Exchanges Service (US5: T043)
 *
 * Orchestrates POS returns, exchanges, register cash drawer refunds,
 * warehouse disposition policies, Gift Card refunds, RBAC/ABAC caps,
 * and supervisor PIN overrides over the shared ERP SalesReturnService &
 * ProductExchangeService.
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { DocumentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { salesReturnService } from '@/modules/returns/services/sales-return.service';
import { returnInspectionService } from '@/modules/returns/services/return-inspection.service';
import { productExchangeService } from '@/modules/returns/services/product-exchange.service';
import { refundPolicyService } from '@/modules/refunds/services/refund-policy.service';
import { refundAuthorizationService } from '@/modules/refunds/services/refund-authorization.service';
import { recordRefundStatusHistory } from '@/modules/refunds/services/refund-status.service';
import { mapRefundToDto } from '@/modules/refunds/utils/refund-mapper';
import { getPosGiftCardAdapter } from '../adapters/pos-gift-card.adapter';
import { posApprovalService } from './pos-approval.service';
import { posAuditService } from './pos-audit.service';
import { posAuthorizationService, PosAuthorizationError } from './pos-authorization.service';
import { posPinService } from './pos-pin.service';
import { PosPricingService } from './pos-pricing.service';
import { CreatePosReturnRequestSchema } from '../schemas/pos.schema';
import { formatDecimal4, toDecimal } from '../utils/pos-math';
import type {
  PosRecentReturnDTO,
  PosReturnDetailDTO,
  PosReturnWarehousePolicy,
} from '../types/pos.types';

export interface ExecutePosReturnOptions {
  enforceRbac?: boolean;
  authUserId?: string | null;
  submitOnlyForApproval?: boolean;
}

export class PosReturnsService {
  /**
   * Execute or stage a POS return (and optional product exchange).
   */
  async executePosReturn(
    input: unknown,
    actorEmployeeId: string | bigint,
    options?: ExecutePosReturnOptions
  ) {
    const validated = CreatePosReturnRequestSchema.parse(input);
    const actorId = BigInt(String(actorEmployeeId));
    const isExchange = Boolean(validated.exchangeItems && validated.exchangeItems.length > 0);

    // Pre-check idempotency
    const existingByKey = await prisma.salesReturn.findUnique({
      where: { idempotencyKey: validated.idempotencyKey },
      include: {
        originalSalesInvoice: true,
        customer: true,
        lines: {
          include: {
            inventoryItem: { include: { productVariant: { include: { product: true } } } },
            destinationWarehouse: true,
          },
        },
        exchange: {
          include: { replacementInvoice: true },
        },
        refundTransactions: {
          include: { paymentTransaction: true },
        },
      },
    });
    if (existingByKey) {
      const existingRefund = await prisma.refundRequest.findFirst({
        where: { salesReturnId: existingByKey.id },
        include: {
          customer: true,
          branch: true,
          salesInvoice: true,
          reason: true,
          items: { include: { product: true, variant: true } },
          approvals: { orderBy: { approvalLevel: 'asc' } },
          payments: { include: { attempts: true } },
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
      return {
        ...salesReturnService.mapSalesReturnDTO(existingByKey, true),
        posTerminalId: validated.posTerminalId,
        posSessionId: validated.posSessionId,
        registerSessionId: validated.registerSessionId ?? null,
        refundMethod: validated.refundMethod,
        refundRequest: existingRefund ? mapRefundToDto(existingRefund) : null,
        exchange: existingByKey.exchange
          ? {
              id: existingByKey.exchange.id.toString(),
              replacementInvoiceId: existingByKey.exchange.replacementInvoiceId.toString(),
              replacementInvoiceNumber: existingByKey.exchange.replacementInvoice?.invoiceNumber ?? '',
              returnCreditAmount: existingByKey.exchange.returnCreditAmount.toString(),
              replacementTotalAmount: existingByKey.exchange.replacementTotalAmount.toString(),
              netDifference: existingByKey.exchange.netDifference.toString(),
            }
          : null,
        approvalId: validated.approvalId ?? null,
      };
    }

    // Load terminal + warehouse assignments + store + original invoice outside lock for policy prep
    const terminal = await prisma.posTerminal.findFirst({
      where: { id: validated.posTerminalId, deletedAt: null },
      include: {
        store: true,
        warehouses: { where: { isActive: true } },
        paymentMethods: true,
      },
    });
    if (!terminal || !terminal.isActive || terminal.status !== 'ACTIVE') {
      throw new Error(
        `POS Terminal #${validated.posTerminalId} must be ACTIVE to process returns.`
      );
    }
    if (!terminal.allowReturns || !terminal.store?.allowReturns) {
      throw new Error(
        `Returns are disabled for terminal ${terminal.terminalCode} or store ${terminal.store?.name ?? ''}.`
      );
    }

    const companyId = terminal.companyId;
    const branchId = terminal.branchId;

    const session = await prisma.posSession.findFirst({
      where: {
        id: BigInt(validated.posSessionId),
        companyId,
        terminalId: terminal.id,
      },
    });
    if (!session || session.status !== 'OPEN') {
      throw new Error(
        `POS Session #${validated.posSessionId} must be OPEN on terminal ${terminal.terminalCode}.`
      );
    }

    const effectiveRegSessionId = validated.registerSessionId
      ? BigInt(validated.registerSessionId)
      : session.registerSessionId;

    if (validated.refundMethod === 'CASH' && effectiveRegSessionId) {
      const regSes = await prisma.posRegisterSession.findFirst({
        where: { id: effectiveRegSessionId, companyId },
        select: { status: true },
      });
      if (!regSes || regSes.status !== 'OPEN') {
        throw new Error('Cash refund requires an OPEN register drawer session.');
      }
    }

    const invoice = await prisma.salesInvoice.findFirst({
      where: {
        id: BigInt(validated.originalSalesInvoiceId),
        companyId,
      },
      include: {
        lines: {
          include: {
            inventoryItem: { include: { productVariant: true } },
          },
        },
        customer: true,
      },
    });
    if (!invoice) {
      throw new Error(`Original Sales Invoice #${validated.originalSalesInvoiceId} not found.`);
    }
    if (invoice.status !== 'POSTED') {
      throw new Error(
        `Cannot process return for invoice ${invoice.invoiceNumber} in status ${invoice.status}.`
      );
    }

    if (validated.refundMethod === 'STORE_CREDIT' && !invoice.customerId) {
      throw new Error('STORE_CREDIT refund requires a customer linked to the original invoice.');
    }
    if (validated.refundMethod === 'GIFT_CARD' && !validated.giftCardNumber) {
      throw new Error('Gift card number is required for GIFT_CARD refund.');
    }
    if (isExchange && !invoice.customerId) {
      throw new Error('POS Product Exchange requires a customer linked to the original invoice.');
    }

    // Validate terminal payment method refund allowance if configured on terminal
    if (!isExchange && terminal.paymentMethods.length > 0) {
      const pmConfig = terminal.paymentMethods.find(
        (m) => m.paymentMethod === validated.refundMethod
      );
      if (pmConfig && (!pmConfig.isEnabled || !pmConfig.allowRefund)) {
        throw new Error(
          `Refund method ${validated.refundMethod} is disabled on terminal ${terminal.terminalCode}.`
        );
      }
    }

    // Resolve line destination warehouses per returnWarehousePolicy
    const returnPolicy = terminal.returnWarehousePolicy as PosReturnWarehousePolicy;
    const settingsRows = await prisma.posSetting.findMany({
      where: {
        companyId,
        settingGroup: { in: ['INVENTORY', 'CHECKOUT', 'GENERAL'] },
        settingKey: {
          in: [
            'return_window_days',
            'max_refund_without_approval',
            'quarantine_warehouse_id',
          ],
        },
        OR: [{ posTerminalId: null }, { posTerminalId: terminal.id }],
      },
    });

    const pickSetting = (key: string): unknown => {
      const termRow = settingsRows.find((s) => s.posTerminalId === terminal.id && s.settingKey === key);
      if (termRow) return termRow.settingValue;
      const storeRow = settingsRows.find((s) => s.storeId === terminal.storeId && s.settingKey === key);
      if (storeRow) return storeRow.settingValue;
      const compRow = settingsRows.find((s) => s.scopeType === 'COMPANY' && s.settingKey === key);
      return compRow?.settingValue;
    };

    const rawQuarantineWh = pickSetting('quarantine_warehouse_id');
    const quarantineWarehouseId =
      rawQuarantineWh && (typeof rawQuarantineWh === 'string' || typeof rawQuarantineWh === 'number')
        ? BigInt(String(rawQuarantineWh))
        : null;

    const preparedReturnLines: Array<{
      salesInvoiceLineId: string;
      inventoryItemId: string;
      quantity: string;
      condition: any;
      disposition: any;
      destinationWarehouseId: string;
      destinationLocationId: string | null;
      reasonNotes: string | null;
    }> = [];

    let estimatedRefundTotal = new Decimal(0);
    const requestedByLine = new Map<string, Decimal>();

    for (const lineInput of validated.lines) {
      returnInspectionService.validateConditionDisposition(
        lineInput.condition,
        lineInput.disposition
      );

      const invLine = invoice.lines.find(
        (l) => l.id.toString() === lineInput.salesInvoiceLineId
      );
      if (!invLine) {
        throw new Error(
          `Invoice line #${lineInput.salesInvoiceLineId} not found on invoice ${invoice.invoiceNumber}.`
        );
      }

      const soldQty = toDecimal(invLine.quantity.toString());
      const alreadyReturned = toDecimal(invLine.returnedQuantity.toString());
      const returnableQty = Decimal.max(0, soldQty.minus(alreadyReturned));
      const reqQty = toDecimal(lineInput.quantityReturned);

      if (!reqQty.isFinite() || reqQty.lessThanOrEqualTo(0)) {
        throw new Error('Return quantity must be greater than zero and cannot be negative.');
      }

      const cumulativeQty = (requestedByLine.get(lineInput.salesInvoiceLineId) ?? new Decimal(0)).plus(reqQty);
      requestedByLine.set(lineInput.salesInvoiceLineId, cumulativeQty);

      if (cumulativeQty.greaterThan(returnableQty)) {
        throw new Error(
          `Return quantity (${cumulativeQty.toFixed(4)}) exceeds remaining returnable quantity (${returnableQty.toFixed(4)}) for invoice line #${lineInput.salesInvoiceLineId}.`
        );
      }

      const lineRatio = soldQty.greaterThan(0) ? reqQty.div(soldQty) : new Decimal(0);
      estimatedRefundTotal = estimatedRefundTotal.plus(
        toDecimal(invLine.lineTotal.toString()).mul(lineRatio)
      );

      const requestedWhId = lineInput.destinationWarehouseId
        ? BigInt(lineInput.destinationWarehouseId)
        : null;
      let resolvedWhId: bigint = terminal.assignedWarehouseId;

      if (returnPolicy === 'DEFAULT_WAREHOUSE') {
        if (requestedWhId && requestedWhId !== terminal.assignedWarehouseId) {
          throw new Error(
            `Terminal policy DEFAULT_WAREHOUSE requires returns to go to warehouse #${terminal.assignedWarehouseId.toString()}.`
          );
        }
        resolvedWhId = terminal.assignedWarehouseId;
      } else if (returnPolicy === 'ORIGINAL_SALE_WAREHOUSE') {
        const origWh = invLine.warehouseId ?? terminal.assignedWarehouseId;
        if (requestedWhId && requestedWhId !== origWh) {
          throw new Error(
            `Terminal policy ORIGINAL_SALE_WAREHOUSE requires returns to go back to sold warehouse #${origWh.toString()}.`
          );
        }
        resolvedWhId = origWh;
      } else if (returnPolicy === 'ANY_ALLOWED_WAREHOUSE') {
        const targetWh = requestedWhId ?? terminal.assignedWarehouseId;
        const allowed =
          targetWh === terminal.assignedWarehouseId ||
          terminal.warehouses.some((w) => w.warehouseId === targetWh && w.canReturn);
        if (!allowed) {
          throw new Error(
            `Warehouse #${targetWh.toString()} is not configured as an allowed return warehouse on terminal ${terminal.terminalCode}.`
          );
        }
        resolvedWhId = targetWh;
      } else if (returnPolicy === 'QUARANTINE_WAREHOUSE') {
        if (quarantineWarehouseId) {
          if (requestedWhId && requestedWhId !== quarantineWarehouseId) {
            throw new Error(
              `Terminal policy QUARANTINE_WAREHOUSE requires return stock into quarantine warehouse #${quarantineWarehouseId.toString()}.`
            );
          }
          resolvedWhId = quarantineWarehouseId;
        } else {
          resolvedWhId = requestedWhId ?? terminal.assignedWarehouseId;
        }
      }

      preparedReturnLines.push({
        salesInvoiceLineId: lineInput.salesInvoiceLineId,
        inventoryItemId: invLine.inventoryItemId.toString(),
        quantity: lineInput.quantityReturned,
        condition: lineInput.condition,
        disposition: lineInput.disposition,
        destinationWarehouseId: resolvedWhId.toString(),
        destinationLocationId: lineInput.destinationLocationId ?? null,
        reasonNotes: lineInput.reasonNotes ?? validated.returnReason,
      });
    }

    // Check return window & refund thresholds
    const rawWindowDays = pickSetting('return_window_days');
    const windowDays =
      rawWindowDays !== undefined && rawWindowDays !== null && !Number.isNaN(Number(rawWindowDays))
        ? Number(rawWindowDays)
        : null;

    let windowExpired = false;
    if (windowDays !== null && windowDays >= 0) {
      const ageMs = Date.now() - invoice.invoiceDate.getTime();
      const ageDays = ageMs / (1000 * 60 * 60 * 24);
      if (ageDays > windowDays) {
        windowExpired = true;
      }
    }

    const rawMaxNoApproval = pickSetting('max_refund_without_approval');
    const maxRefundNoApproval =
      rawMaxNoApproval !== undefined &&
      rawMaxNoApproval !== null &&
      !Number.isNaN(Number(rawMaxNoApproval))
        ? Number(rawMaxNoApproval)
        : null;

    const estimatedNum = Number(estimatedRefundTotal.toFixed(4));
    let requiresOverrideApproval = windowExpired;
    if (maxRefundNoApproval !== null && estimatedNum > maxRefundNoApproval) {
      requiresOverrideApproval = true;
    }

    if (options?.enforceRbac) {
      const evalDecision = await posAuthorizationService.evaluate({
        companyId,
        employeeId: actorId,
        authUserId: options.authUserId,
        requiredPermission: 'pos.return.create',
        legacyAliasPermission: 'refunds.request.create_pos',
        terminalId: terminal.id,
        posSessionId: session.id,
        registerSessionId: effectiveRegSessionId ?? undefined,
        requestedRefundAmount: estimatedNum,
      });

      if (!evalDecision.allowed && !evalDecision.requiresApproval) {
        throw new PosAuthorizationError(evalDecision.reason || 'Return forbidden by POS RBAC', 'RBAC_DENIED');
      }
      if (evalDecision.requiresApproval) {
        requiresOverrideApproval = true;
      }

      if (validated.refundMethod === 'CASH') {
        await posAuthorizationService.assertAccess({
          companyId,
          employeeId: actorId,
          authUserId: options.authUserId,
          requiredPermission: 'pos.refund.cash',
          terminalId: terminal.id,
          posSessionId: session.id,
        });
      }

      if (isExchange) {
        await posAuthorizationService.assertAccess({
          companyId,
          employeeId: actorId,
          authUserId: options.authUserId,
          requiredPermission: 'pos.exchange.create',
          terminalId: terminal.id,
          posSessionId: session.id,
        });
      }
    }

    // If an inline supervisor PIN override was passed and no existing approvalId, verify & record approval first
    let verifiedApprovalId: string | null = validated.approvalId ?? null;
    if (!verifiedApprovalId && validated.supervisorEmployeeId && validated.supervisorPin) {
      const granted = await posApprovalService.grantInlinePinOverride({
        companyId,
        requestedByEmployeeId: actorId,
        enforceRbac: options?.enforceRbac ?? true,
        data: {
          terminalId: terminal.id,
          posSessionId: session.id.toString(),
          registerSessionId: effectiveRegSessionId?.toString() ?? null,
          operationType: 'REFUND_OVERRIDE',
          referenceEntityType: 'SALES_INVOICE',
          referenceEntityId: invoice.id.toString(),
          requestedAmount: estimatedRefundTotal.toFixed(4),
          reason: validated.overrideReason || validated.returnReason,
          approverEmployeeId: validated.supervisorEmployeeId,
          approverPin: validated.supervisorPin,
        },
      });
      verifiedApprovalId = granted.id;
    }

    if (requiresOverrideApproval && !verifiedApprovalId && !options?.submitOnlyForApproval) {
      throw new PosAuthorizationError(
        windowExpired
          ? `Return window (${windowDays} days) expired for invoice ${invoice.invoiceNumber}; supervisor PIN or approval is required.`
          : `Refund amount (${estimatedRefundTotal.toFixed(2)}) exceeds limit; supervisor PIN or approval is required.`,
        'APPROVAL_REQUIRED'
      );
    }

    // Pre-resolve authoritative pricing for exchange items if needed
    const resolvedExchangeItems: Array<{
      inventoryItemId: string;
      warehouseId: string;
      unitOfMeasureId: string;
      quantity: string;
      unitPrice: string;
      discountAmount: string;
      taxAmount: string;
    }> = [];

    if (isExchange && validated.exchangeItems) {
      for (const exItem of validated.exchangeItems) {
        const invItem = await prisma.inventoryItem.findFirst({
          where: { id: BigInt(exItem.inventoryItemId), companyId },
          include: { productVariant: { include: { product: true } } },
        });
        if (!invItem) {
          throw new Error(`Replacement inventory item #${exItem.inventoryItemId} not found.`);
        }

        let unitPrice = exItem.unitPrice ?? null;
        if (!unitPrice) {
          const resolved = await PosPricingService.resolveScannedItemPrice({
            companyId: companyId.toString(),
            productId: invItem.productVariant.productId.toString(),
            productVariantId: invItem.productVariantId.toString(),
            unitOfMeasureId: exItem.unitOfMeasureId,
            quantity: exItem.quantity,
            customerId: invoice.customerId?.toString() ?? null,
            posTerminalId: terminal.id,
            storeId: terminal.storeId,
            branchId: terminal.branchId.toString(),
          });
          unitPrice =
            resolved.status === 'RESOLVED' ? resolved.finalUnitPrice : '0.0000';
        }

        resolvedExchangeItems.push({
          inventoryItemId: exItem.inventoryItemId,
          warehouseId: exItem.warehouseId || terminal.assignedWarehouseId.toString(),
          unitOfMeasureId: exItem.unitOfMeasureId,
          quantity: exItem.quantity,
          unitPrice: toDecimal(unitPrice).toFixed(4),
          discountAmount: '0.0000',
          taxAmount: '0.0000',
        });
      }
    }

    // Stage pending return ONLY (if supervisor queue approval is requested via submitOnlyForApproval)
    if (options?.submitOnlyForApproval) {
      const staged = await prisma.$transaction(async (tx) => {
        const retDto = await salesReturnService.createSalesReturn(
          {
            companyId: companyId.toString(),
            salesInvoiceId: invoice.id.toString(),
            branchId: branchId.toString(),
            lines: preparedReturnLines,
            autoPost: false,
            promotionReturnPolicyOverride: validated.promotionReturnPolicyOverride,
            giftReturned: validated.giftReturned,
            giftFallbackValue: validated.giftFallbackValue,
            idempotencyKey: validated.idempotencyKey,
          },
          actorId.toString(),
          tx
        );

        await tx.salesReturn.update({
          where: { id: BigInt(retDto.id) },
          data: { status: 'SUBMITTED', approvedByEmployeeId: null, approvedAt: null },
        });

        const refundRequest = await this.syncLinkedRefundRequestInTx(tx, {
          companyId,
          branchId,
          terminalId: terminal.id,
          storeId: terminal.storeId,
          posSessionId: session.id,
          registerSessionId: effectiveRegSessionId,
          actorId,
          invoice,
          validated,
          retDto,
          status: 'PENDING_APPROVAL',
          isExchange,
          approvedById: null,
          exchangeResult: null,
        });

        return { ...retDto, refundRequest };
      });

      const approval = await posApprovalService.requestApproval({
        companyId,
        requestedByEmployeeId: actorId,
        authUserId: options?.authUserId,
        enforceRbac: false,
        data: {
          terminalId: terminal.id,
          posSessionId: session.id.toString(),
          registerSessionId: effectiveRegSessionId?.toString() ?? null,
          operationType: 'REFUND_OVERRIDE',
          referenceEntityType: 'SALES_RETURN',
          referenceEntityId: staged.id,
          requestedAmount: staged.totalRefundAmount,
          reason: validated.overrideReason || validated.returnReason,
        },
      });

      return {
        ...staged,
        status: 'SUBMITTED',
        posTerminalId: terminal.id,
        posSessionId: session.id.toString(),
        registerSessionId: effectiveRegSessionId?.toString() ?? null,
        refundMethod: validated.refundMethod,
        approvalId: approval.id,
        exchange: null,
      };
    }

    // Execute full atomic POS Return + (optional) Exchange
    return await prisma.$transaction(
      async (tx) => {
        let approvedById: bigint | null = null;
        if (verifiedApprovalId) {
          const appRow = await posApprovalService.assertValidApprovalInTx(tx, {
            companyId,
            approvalId: verifiedApprovalId,
            expectedOperations: ['REFUND_OVERRIDE'],
            requesterEmployeeId: actorId,
          });
          approvedById = appRow.approverEmployeeId ?? null;
        }

        const useCustomPaymentMethod =
          !isExchange &&
          validated.refundMethod !== 'STORE_CREDIT' &&
          validated.refundMethod !== 'CASH' &&
          validated.refundMethod !== 'BANK_TRANSFER';

        const retDto = await salesReturnService.createSalesReturn(
          {
            companyId: companyId.toString(),
            salesInvoiceId: invoice.id.toString(),
            branchId: branchId.toString(),
            lines: preparedReturnLines,
            autoPost: !isExchange && !useCustomPaymentMethod,
            refundMode:
              validated.refundMethod === 'STORE_CREDIT'
                ? 'STORE_CREDIT'
                : validated.refundMethod === 'CASH'
                  ? 'CASH_REFUND'
                  : 'BANK_REFUND',
            approvedByEmployeeId: approvedById?.toString() ?? undefined,
            promotionReturnPolicyOverride: validated.promotionReturnPolicyOverride,
            giftReturned: validated.giftReturned,
            giftFallbackValue: validated.giftFallbackValue,
            idempotencyKey: validated.idempotencyKey,
          },
          actorId.toString(),
          tx
        );

        let finalReturnDto = retDto;

        if (useCustomPaymentMethod) {
          finalReturnDto = await salesReturnService.postSalesReturn(
            {
              salesReturnId: retDto.id,
              refundMode: 'BANK_REFUND',
              approvedByEmployeeId: approvedById?.toString() ?? undefined,
              posSessionId: session.id.toString(),
              idempotencyKey: `POST-${validated.idempotencyKey}`,
            },
            actorId.toString(),
            tx
          );

          // Update created paymentTransaction to the actual POS tender (CARD/MOBILE_WALLET/GIFT_CARD/OTHER)
          let cardRef: string | null = null;
          if (validated.refundMethod === 'GIFT_CARD' && validated.giftCardNumber) {
            const gcRes = await getPosGiftCardAdapter().refundCard({
              companyId: companyId.toString(),
              cardNumber: validated.giftCardNumber,
              amount: finalReturnDto.totalRefundAmount,
              returnId: finalReturnDto.id,
              idempotencyKey: `GC-RFD-${validated.idempotencyKey}`,
            });
            cardRef = `GC-REFUND:${validated.giftCardNumber}:BAL=${gcRes.newBalance}`;
          }

          await tx.paymentTransaction.updateMany({
            where: { idempotencyKey: `RFD-POST-${validated.idempotencyKey}` },
            data: {
              paymentMethod: validated.refundMethod,
              posSessionId: session.id,
              ...(cardRef ? { paymentReference: cardRef } : {}),
            },
          });
        } else if (!isExchange && validated.refundMethod === 'CASH') {
          await tx.paymentTransaction.updateMany({
            where: { idempotencyKey: `RFD-POST-${validated.idempotencyKey}` },
            data: { posSessionId: session.id },
          });
        }

        let exchangeResult: any = null;
        let netCashDelta = new Decimal(0); // positive = cash out (refund), negative = cash in (surplus collected)

        if (isExchange) {
          exchangeResult = await productExchangeService.executeProductExchange(
            {
              companyId: companyId.toString(),
              salesReturnId: finalReturnDto.id,
              branchId: branchId.toString(),
              posSessionId: session.id.toString(),
              replacementItems: resolvedExchangeItems,
              paymentMethodForSurplus:
                (validated.exchangeSurplusMethod as any) ||
                (validated.refundMethod === 'GIFT_CARD' || validated.refundMethod === 'OTHER'
                  ? 'CASH'
                  : validated.refundMethod),
              refundMethodForExcessCredit: validated.exchangeExcessRefundMethod ?? 'STORE_CREDIT',
              idempotencyKey: `EX-${validated.idempotencyKey}`,
            },
            actorId.toString(),
            tx
          );

          finalReturnDto = { ...finalReturnDto, status: 'POSTED' };

          const netDiff = toDecimal(exchangeResult.netDifference);
          if (netDiff.isNegative() && (validated.exchangeExcessRefundMethod === 'CASH' || validated.refundMethod === 'CASH')) {
            netCashDelta = netDiff.abs();
          } else if (netDiff.greaterThan(0) && (validated.exchangeSurplusMethod === 'CASH' || (!validated.exchangeSurplusMethod && validated.refundMethod === 'CASH'))) {
            netCashDelta = netDiff.negated();
          }
        } else if (validated.refundMethod === 'CASH') {
          netCashDelta = toDecimal(finalReturnDto.totalRefundAmount);
        }

        // Update PosRegisterSession, PosSession, PosSessionCashMovement & PosEmployeeShift
        const returnTotalDec = toDecimal(finalReturnDto.totalRefundAmount);

        const curSession = await tx.posSession.findUnique({ where: { id: session.id } });
        if (curSession) {
          const nextReturns = toDecimal(curSession.totalReturns.toString()).plus(returnTotalDec);
          const nextSessionExpected = toDecimal(curSession.expectedCash.toString()).minus(netCashDelta);
          await tx.posSession.update({
            where: { id: session.id },
            data: {
              totalReturns: new Prisma.Decimal(formatDecimal4(nextReturns)),
              expectedCash: new Prisma.Decimal(formatDecimal4(nextSessionExpected)),
              lastActivityAt: new Date(),
            },
          });
        }

        if (effectiveRegSessionId && !netCashDelta.isZero()) {
          const regSes = await tx.posRegisterSession.findUnique({
            where: { id: effectiveRegSessionId },
          });
          if (regSes) {
            if (netCashDelta.greaterThan(0)) {
              const nextRefunds = toDecimal(regSes.cashRefundsTotal.toString()).plus(netCashDelta);
              const nextExpected = toDecimal(regSes.expectedCash.toString()).minus(netCashDelta);
              await tx.posRegisterSession.update({
                where: { id: regSes.id },
                data: {
                  cashRefundsTotal: new Prisma.Decimal(formatDecimal4(nextRefunds)),
                  expectedCash: new Prisma.Decimal(formatDecimal4(nextExpected)),
                },
              });
              await tx.posSessionCashMovement.create({
                data: {
                  posSessionId: session.id,
                  registerSessionId: regSes.id,
                  movementType: 'CASH_REFUND',
                  amount: new Prisma.Decimal(formatDecimal4(netCashDelta)),
                  reason: `Cash refund for POS Return ${finalReturnDto.returnNumber}`,
                  performedByEmployeeId: actorId,
                  authorizedByEmployeeId: approvedById ?? undefined,
                  referenceType: 'SALES_RETURN',
                  referenceId: finalReturnDto.id,
                },
              });
            } else {
              const cashInAmt = netCashDelta.abs();
              const nextSales = toDecimal(regSes.cashSalesTotal.toString()).plus(cashInAmt);
              const nextExpected = toDecimal(regSes.expectedCash.toString()).plus(cashInAmt);
              await tx.posRegisterSession.update({
                where: { id: regSes.id },
                data: {
                  cashSalesTotal: new Prisma.Decimal(formatDecimal4(nextSales)),
                  expectedCash: new Prisma.Decimal(formatDecimal4(nextExpected)),
                },
              });
              await tx.posSessionCashMovement.create({
                data: {
                  posSessionId: session.id,
                  registerSessionId: regSes.id,
                  movementType: 'CASH_SALE',
                  amount: new Prisma.Decimal(formatDecimal4(cashInAmt)),
                  reason: `Exchange surplus collected for POS Return ${finalReturnDto.returnNumber}`,
                  performedByEmployeeId: actorId,
                  referenceType: 'SALES_EXCHANGE',
                  referenceId: exchangeResult?.id ?? finalReturnDto.id,
                },
              });
            }
          }
        }

        const activeShift = await tx.posEmployeeShift.findFirst({
          where: {
            companyId,
            posSessionId: session.id,
            employeeId: actorId,
            status: 'ACTIVE',
          },
        });
        if (activeShift) {
          await tx.posEmployeeShift.update({
            where: { id: activeShift.id },
            data: {
              returnsTotal: new Prisma.Decimal(
                formatDecimal4(toDecimal(activeShift.returnsTotal.toString()).plus(returnTotalDec))
              ),
            },
          });
        }

        await posAuditService.recordInTx(tx, {
          companyId,
          actorAuthId: options?.authUserId ?? undefined,
          actorEmployeeId: actorId,
          eventType: isExchange ? 'POS_EXCHANGE_CREATED' : 'POS_RETURN_CREATED',
          targetEntityType: 'POS_RETURN',
          targetEntityId: finalReturnDto.id,
          terminalId: terminal.id,
          reason: validated.returnReason,
          newValues: {
            returnNumber: finalReturnDto.returnNumber,
            originalInvoiceNumber: invoice.invoiceNumber,
            totalRefundAmount: finalReturnDto.totalRefundAmount,
            refundMethod: validated.refundMethod,
            exchangeId: exchangeResult?.id ?? null,
            approvalId: verifiedApprovalId,
          },
          domainEvent: {
            eventType: 'pos.return.created',
            aggregateType: 'SalesReturn',
            aggregateId: finalReturnDto.id,
            payload: {
              companyId: companyId.toString(),
              branchId: branchId.toString(),
              terminalId: terminal.id,
              posSessionId: session.id.toString(),
              salesReturnId: finalReturnDto.id,
              originalInvoiceId: invoice.id.toString(),
              refundAmount: Number(finalReturnDto.totalRefundAmount),
              actorEmployeeId: actorId.toString(),
            },
          },
        });

        const refundRequest = await this.syncLinkedRefundRequestInTx(tx, {
          companyId,
          branchId,
          terminalId: terminal.id,
          storeId: terminal.storeId,
          posSessionId: session.id,
          registerSessionId: effectiveRegSessionId,
          actorId,
          invoice,
          validated,
          retDto: finalReturnDto,
          status: 'COMPLETED',
          isExchange,
          approvedById,
          exchangeResult,
        });

        return {
          ...finalReturnDto,
          posTerminalId: terminal.id,
          posSessionId: session.id.toString(),
          registerSessionId: effectiveRegSessionId?.toString() ?? null,
          refundMethod: validated.refundMethod,
          exchange: exchangeResult,
          approvalId: verifiedApprovalId,
          refundRequest,
        };
      },
      { maxWait: 10000, timeout: 30000 }
    );
  }

  /**
   * Approve and post a staged/submitted POS return (enforcing SoD + optional supervisor PIN).
   */
  async approveAndPostReturn(params: {
    companyId: string | bigint;
    salesReturnId: string;
    approverEmployeeId: string | bigint;
    authUserId?: string | null;
    enforceRbac?: boolean;
    refundMethod?: 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'MOBILE_WALLET' | 'STORE_CREDIT' | 'GIFT_CARD' | 'OTHER';
    posTerminalId?: string;
    posSessionId?: string;
    registerSessionId?: string;
    approverPin?: string;
    decisionNotes?: string;
  }) {
    const companyId = BigInt(String(params.companyId));
    const approverId = BigInt(String(params.approverEmployeeId));

    const existingReturn = await prisma.salesReturn.findFirst({
      where: { id: BigInt(params.salesReturnId), companyId },
      include: { originalSalesInvoice: true },
    });
    if (!existingReturn) {
      throw new Error(`Sales return #${params.salesReturnId} not found.`);
    }
    if (existingReturn.status === 'POSTED') {
      return await this.getReturnDetail(companyId.toString(), existingReturn.id.toString());
    }

    posAuthorizationService.assertSeparationOfDuties(
      existingReturn.createdByEmployeeId,
      approverId,
      'POS return approval'
    );
    refundAuthorizationService.assertNotSelfApproval(
      existingReturn.createdByEmployeeId,
      approverId,
    );

    const linkedRefund = await prisma.refundRequest.findFirst({
      where: { salesReturnId: existingReturn.id },
      select: { id: true, refundNumber: true },
    });
    if (linkedRefund) {
      throw new PosAuthorizationError(
        `Return ${existingReturn.returnNumber} is managed by the Refunds module (${linkedRefund.refundNumber}). Approve and process it from the Refunds module.`,
        'APPROVAL_REQUIRED'
      );
    }

    const terminalId = params.posTerminalId ?? existingReturn.originalSalesInvoice.posTerminalId ?? undefined;
    if (params.enforceRbac !== false) {
      await posAuthorizationService.assertAccess({
        companyId,
        employeeId: approverId,
        authUserId: params.authUserId,
        requiredPermission: 'pos.return.override',
        terminalId,
        requestedRefundAmount: Number(existingReturn.totalRefundAmount.toString()),
        requireAssignedToTerminal: false,
      });
    }

    if (params.approverPin && terminalId) {
      await posPinService.verifyEmployeePin(
        companyId,
        terminalId,
        approverId,
        params.approverPin,
        'SUPERVISOR_OVERRIDE'
      );
    }

    const refundMethod = params.refundMethod ?? 'CASH';
    const refundMode =
      refundMethod === 'STORE_CREDIT'
        ? 'STORE_CREDIT'
        : refundMethod === 'CASH'
          ? 'CASH_REFUND'
          : 'BANK_REFUND';

    return await prisma.$transaction(async (tx) => {
      const posted = await salesReturnService.postSalesReturn(
        {
          salesReturnId: existingReturn.id.toString(),
          refundMode,
          approvedByEmployeeId: approverId.toString(),
          posSessionId: params.posSessionId ?? null,
          idempotencyKey: `POS-APR-${existingReturn.id.toString()}`,
        },
        approverId.toString(),
        tx
      );

      await tx.salesReturn.update({
        where: { id: existingReturn.id },
        data: {
          approvedByEmployeeId: approverId,
          approvedAt: new Date(),
        },
      });

      if (refundMethod !== 'CASH' && refundMethod !== 'STORE_CREDIT' && refundMethod !== 'BANK_TRANSFER') {
        await tx.paymentTransaction.updateMany({
          where: { idempotencyKey: `RFD-POS-APR-${existingReturn.id.toString()}` },
          data: { paymentMethod: refundMethod },
        });
      }

      // Sync any pending PosActionApproval referencing this return
      await tx.posActionApproval.updateMany({
        where: {
          companyId,
          referenceEntityType: 'SALES_RETURN',
          referenceEntityId: existingReturn.id.toString(),
          status: 'PENDING',
        },
        data: {
          status: 'APPROVED',
          approverEmployeeId: approverId,
          decisionNotes: params.decisionNotes ?? 'Return approved and posted',
          decidedAt: new Date(),
        },
      });

      // Update cash drawer & session if CASH refund
      const returnTotalDec = toDecimal(posted.totalRefundAmount);
      if (params.posSessionId) {
        const curSes = await tx.posSession.findUnique({ where: { id: BigInt(params.posSessionId) } });
        if (curSes) {
          await tx.posSession.update({
            where: { id: curSes.id },
            data: {
              totalReturns: new Prisma.Decimal(
                formatDecimal4(toDecimal(curSes.totalReturns.toString()).plus(returnTotalDec))
              ),
              ...(refundMethod === 'CASH'
                ? {
                    expectedCash: new Prisma.Decimal(
                      formatDecimal4(toDecimal(curSes.expectedCash.toString()).minus(returnTotalDec))
                    ),
                  }
                : {}),
            },
          });
        }
      }

      if (refundMethod === 'CASH' && params.registerSessionId) {
        const regSes = await tx.posRegisterSession.findUnique({
          where: { id: BigInt(params.registerSessionId) },
        });
        if (regSes) {
          await tx.posRegisterSession.update({
            where: { id: regSes.id },
            data: {
              cashRefundsTotal: new Prisma.Decimal(
                formatDecimal4(toDecimal(regSes.cashRefundsTotal.toString()).plus(returnTotalDec))
              ),
              expectedCash: new Prisma.Decimal(
                formatDecimal4(toDecimal(regSes.expectedCash.toString()).minus(returnTotalDec))
              ),
            },
          });
          await tx.posSessionCashMovement.create({
            data: {
              posSessionId: params.posSessionId ? BigInt(params.posSessionId) : null,
              registerSessionId: regSes.id,
              movementType: 'CASH_REFUND',
              amount: new Prisma.Decimal(formatDecimal4(returnTotalDec)),
              reason: `Approved return refund ${posted.returnNumber}`,
              performedByEmployeeId: approverId,
              authorizedByEmployeeId: approverId,
              referenceType: 'SALES_RETURN',
              referenceId: existingReturn.id.toString(),
            },
          });
        }
      }

      await posAuditService.recordInTx(tx, {
        companyId,
        actorAuthId: params.authUserId ?? undefined,
        actorEmployeeId: approverId,
        targetEmployeeId: existingReturn.createdByEmployeeId,
        eventType: 'POS_RETURN_APPROVED',
        targetEntityType: 'POS_RETURN',
        targetEntityId: existingReturn.id.toString(),
        terminalId,
        reason: params.decisionNotes ?? 'POS Return approved and posted',
        newValues: {
          returnNumber: posted.returnNumber,
          refundMethod,
          totalRefundAmount: posted.totalRefundAmount,
        },
        domainEvent: {
          eventType: 'pos.return.approved',
          aggregateType: 'SalesReturn',
          aggregateId: existingReturn.id.toString(),
          payload: {
            companyId: companyId.toString(),
            branchId: existingReturn.branchId.toString(),
            terminalId: terminalId ?? '',
            posSessionId: params.posSessionId ?? '',
            salesReturnId: existingReturn.id.toString(),
            originalInvoiceId: existingReturn.originalSalesInvoiceId.toString(),
            refundAmount: Number(posted.totalRefundAmount),
            actorEmployeeId: approverId.toString(),
          },
        },
      });

      // Sync any linked unified RefundRequest record to COMPLETED
      const linkedRefund = await tx.refundRequest.findFirst({
        where: { salesReturnId: existingReturn.id },
      });
      if (linkedRefund) {
        const now = new Date();
        await tx.refundApproval.updateMany({
          where: { refundId: linkedRefund.id, decision: 'PENDING' },
          data: {
            decision: 'APPROVED',
            approvedBy: approverId,
            comments: params.decisionNotes ?? 'POS Return approved and posted',
            decidedAt: now,
          },
        });
        await tx.refundRequest.update({
          where: { id: linkedRefund.id },
          data: {
            status: 'COMPLETED',
            paymentStatus: 'REFUNDED',
            inventoryStatus: 'PROCESSED',
            approvedBy: approverId,
            approvedAt: now,
            completedAt: now,
            approvedAmount: posted.totalRefundAmount,
            refundedAmount: posted.totalRefundAmount,
          },
        });
        await recordRefundStatusHistory(tx, {
          refundId: linkedRefund.id,
          previousStatus: linkedRefund.status,
          newStatus: 'COMPLETED',
          changedBy: approverId,
          changeReason: params.decisionNotes ?? 'POS Return approved and posted',
        });
      }

      return posted;
    });
  }

  async getReturnDetail(companyId: string, returnId: string): Promise<PosReturnDetailDTO> {
    const row = await prisma.salesReturn.findFirst({
      where: { id: BigInt(returnId), companyId: BigInt(companyId) },
      include: {
        originalSalesInvoice: true,
        customer: true,
        lines: {
          include: {
            inventoryItem: { include: { productVariant: { include: { product: true } } } },
            destinationWarehouse: true,
          },
        },
        inspections: true,
        exchange: { include: { replacementInvoice: true } },
        refundTransactions: { include: { paymentTransaction: true } },
      },
    });
    if (!row) {
      throw new Error(`Sales return #${returnId} not found.`);
    }
    const linkedRefund = await prisma.refundRequest.findFirst({
      where: { salesReturnId: row.id },
      include: {
        customer: true,
        branch: true,
        salesInvoice: true,
        reason: true,
        createdByEmployee: { select: { id: true, firstName: true, lastName: true } },
        approvedByEmployee: { select: { id: true, firstName: true, lastName: true } },
        items: { include: { product: true, variant: true } },
        approvals: {
          include: {
            requestedByEmployee: { select: { id: true, firstName: true, lastName: true } },
            assignedApproverEmployee: { select: { id: true, firstName: true, lastName: true } },
            approvedByEmployee: { select: { id: true, firstName: true, lastName: true } },
          },
          orderBy: { approvalLevel: 'asc' },
        },
        inspections: { orderBy: { inspectedAt: 'desc' } },
        dispositions: { orderBy: { processedAt: 'desc' } },
        payments: { include: { attempts: true } },
        statusHistory: {
          include: {
            changedByEmp: { select: { id: true, firstName: true, lastName: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    return {
      ...salesReturnService.mapSalesReturnDTO(row, false),
      createdByEmployeeId: row.createdByEmployeeId.toString(),
      rejectionReason: row.rejectionReason ?? null,
      refundRequest: linkedRefund ? mapRefundToDto(linkedRefund) : null,
      exchange: row.exchange
        ? {
            id: row.exchange.id.toString(),
            replacementInvoiceId: row.exchange.replacementInvoiceId.toString(),
            replacementInvoiceNumber: row.exchange.replacementInvoice?.invoiceNumber ?? '',
            returnCreditAmount: row.exchange.returnCreditAmount.toString(),
            replacementTotalAmount: row.exchange.replacementTotalAmount.toString(),
            netDifference: row.exchange.netDifference.toString(),
          }
        : null,
      refundTransactions: row.refundTransactions.map((rf) => ({
        id: rf.id.toString(),
        paymentMethod: rf.paymentTransaction?.paymentMethod ?? null,
        amount: rf.paymentTransaction?.amount.toString() ?? row.totalRefundAmount.toString(),
        paymentReference: rf.paymentTransaction?.paymentReference ?? null,
      })),
    };
  }

  private async syncLinkedRefundRequestInTx(
    tx: Prisma.TransactionClient,
    params: {
      companyId: bigint
      branchId: bigint
      terminalId: string
      storeId: string
      posSessionId: bigint
      registerSessionId: bigint | null
      actorId: bigint
      // biome-ignore lint/suspicious/noExplicitAny: Prisma invoice payload shape varies across return flows
      invoice: any
      // biome-ignore lint/suspicious/noExplicitAny: Validated return payload forwarded from route handler
      validated: any
      // biome-ignore lint/suspicious/noExplicitAny: Serialized return DTO shape
      retDto: any
      status: 'PENDING_APPROVAL' | 'COMPLETED'
      isExchange: boolean
      approvedById: bigint | null
      // biome-ignore lint/suspicious/noExplicitAny: Optional exchange result payload
      exchangeResult: any
    },
  ) {
    const sequenceService = new DocumentSequenceService();
    const refundNumber = await sequenceService.nextNumber(
      {
        companyId: params.companyId,
        branchId: params.branchId,
        terminalId: params.terminalId,
        documentType: 'REFUND',
      },
      tx,
    );

    const policyEval = await refundPolicyService
      .evaluatePolicy(
        {
          companyId: params.companyId,
          branchId: params.branchId,
          salesChannelId: params.invoice.salesChannelId ?? null,
          productCategoryIds: [],
          refundType: params.isExchange ? 'EXCHANGE' : 'PARTIAL_REFUND',
          invoiceDate: params.invoice.invoiceDate,
          requestedTotalAmount: params.retDto.totalRefundAmount ?? '0.0000',
          isWithoutInvoice: false,
          isWithoutReturn: false,
          reasonRequiresApproval: false,
          reasonRequiresPhysicalReturn: true,
          reasonRequiresInspection: false,
          hasPolicyOverride: Boolean(params.approvedById),
          overrideReason: params.validated.overrideReason ?? null,
          actor: { employeeId: params.actorId, companyId: params.companyId },
        },
        tx,
      )
      .catch(() => ({ appliedOverride: false }));

    const totalDec = new Decimal(params.retDto.totalRefundAmount ?? '0');
    const isCompleted = params.status === 'COMPLETED';
    const createdRefund = await tx.refundRequest.create({
      data: {
        companyId: params.companyId,
        refundNumber,
        salesInvoiceId: params.invoice.id,
        salesOrderId: params.invoice.salesOrderId ?? null,
        customerId: params.invoice.customerId ?? null,
        branchId: params.branchId,
        storeId: params.storeId,
        posTerminalId: params.terminalId,
        cashSessionId: params.posSessionId,
        registerSessionId: params.registerSessionId,
        salesChannelId: params.invoice.salesChannelId ?? null,
        salesReturnId: BigInt(params.retDto.id),
        exchangeId: params.exchangeResult?.id ? BigInt(params.exchangeResult.id) : null,
        replacementInvoiceId: params.exchangeResult?.replacementInvoiceId
          ? BigInt(params.exchangeResult.replacementInvoiceId)
          : null,
        refundSource: 'POS',
        refundType: params.isExchange ? 'EXCHANGE' : 'PARTIAL_REFUND',
        status: params.status,
        paymentStatus: isCompleted ? 'REFUNDED' : 'NOT_STARTED',
        inventoryStatus: isCompleted ? 'PROCESSED' : 'NOT_RECEIVED',
        requiresPhysicalReturn: true,
        requiresInspection: false,
        isWithoutInvoice: false,
        policyOverrideApplied: Boolean(params.approvedById || policyEval.appliedOverride),
        policyOverrideReason: params.validated.overrideReason ?? null,
        currencyId: params.invoice.currencyId ?? 1,
        exchangeRate: params.invoice.exchangeRate?.toString() ?? '1.000000',
        subtotal: totalDec.toFixed(4),
        discountAmount: '0.0000',
        promotionClawbackAmount: '0.0000',
        taxAmount: '0.0000',
        totalAmount: totalDec.toFixed(4),
        approvedAmount: isCompleted ? totalDec.toFixed(4) : '0.0000',
        refundedAmount: isCompleted ? totalDec.toFixed(4) : '0.0000',
        notes: params.validated.returnReason ?? null,
        idempotencyKey: `POS-RFD-${params.validated.idempotencyKey}`,
        createdBy: params.actorId,
        submittedAt: new Date(),
        approvedBy: params.approvedById ?? (isCompleted ? params.actorId : null),
        approvedAt: isCompleted ? new Date() : null,
        completedAt: isCompleted ? new Date() : null,
      },
    });

    for (const lineInput of params.validated.lines) {
      const invLine = params.invoice.lines.find(
        // biome-ignore lint/suspicious/noExplicitAny: Untyped Prisma invoice line entry
        (l: any) => l.id.toString() === lineInput.salesInvoiceLineId,
      );
      if (!invLine?.inventoryItem?.productVariant) continue;
      const cond =
        lineInput.condition === 'MISSING_PARTS' ? 'INCOMPLETE' : lineInput.condition ?? 'GOOD';
      const unitPrice = new Decimal(invLine.unitPrice?.toString() ?? '0');
      const qty = new Decimal(lineInput.quantityReturned ?? '0');
      await tx.refundItem.create({
        data: {
          refundId: createdRefund.id,
          salesItemId: invLine.id,
          productId: invLine.inventoryItem.productVariant.productId,
          variantId: invLine.inventoryItem.productVariantId,
          inventoryItemId: invLine.inventoryItemId,
          unitId: invLine.unitOfMeasureId,
          quantity: qty.toFixed(4),
          receivedQuantity: isCompleted ? qty.toFixed(4) : '0.0000',
          disposedQuantity: isCompleted ? qty.toFixed(4) : '0.0000',
          unitPrice: unitPrice.toFixed(4),
          refundAmount: unitPrice.mul(qty).toFixed(4),
          condition: cond,
          notes: lineInput.reasonNotes ?? params.validated.returnReason ?? null,
        },
      });
    }

    if (params.status === 'PENDING_APPROVAL') {
      await tx.refundApproval.create({
        data: {
          refundId: createdRefund.id,
          approvalLevel: 1,
          requestedBy: params.actorId,
          decision: 'PENDING',
        },
      });
    }

    if (isCompleted) {
      await tx.refundPayment.create({
        data: {
          companyId: params.companyId,
          refundId: createdRefund.id,
          paymentMethod: params.validated.refundMethod ?? 'CASH',
          amount: totalDec.toFixed(4),
          currencyId: params.invoice.currencyId ?? 1,
          status: 'REFUNDED',
          idempotencyKey: `POS-RFD-PAY-${params.validated.idempotencyKey}`,
          processedBy: params.actorId,
          processedAt: new Date(),
        },
      });
    }

    await recordRefundStatusHistory(tx, {
      refundId: createdRefund.id,
      previousStatus: null,
      newStatus: params.status,
      changedBy: params.actorId,
      changeReason: `POS Return ${params.retDto.returnNumber}`,
    });

    await tx.eventOutbox.create({
      data: {
        eventType: isCompleted ? 'refund.completed' : 'refund.approval_required',
        aggregateType: 'RefundRequest',
        aggregateId: createdRefund.id.toString(),
        payload: {
          companyId: params.companyId.toString(),
          branchId: params.branchId.toString(),
          refundId: createdRefund.id.toString(),
          refundNumber,
          refundType: createdRefund.refundType,
          refundSource: 'POS',
          status: params.status,
          paymentStatus: createdRefund.paymentStatus,
          inventoryStatus: createdRefund.inventoryStatus,
          totalAmount: createdRefund.totalAmount.toString(),
          currencyId: createdRefund.currencyId,
          actorEmployeeId: params.actorId.toString(),
        },
      },
    });

    const fullRefund = await tx.refundRequest.findUnique({
      where: { id: createdRefund.id },
      include: {
        customer: true,
        branch: true,
        salesInvoice: true,
        reason: true,
        items: { include: { product: true, variant: true } },
        approvals: { orderBy: { approvalLevel: 'asc' } },
        payments: { include: { attempts: true } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    return fullRefund ? mapRefundToDto(fullRefund) : null;
  }

  async listPosReturns(
    companyId: string,
    filter?: { branchId?: string; status?: string; search?: string; limit?: number }
  ): Promise<PosRecentReturnDTO[]> {
    const trimmedSearch = filter?.search?.trim();
    const rows = await prisma.salesReturn.findMany({
      where: {
        companyId: BigInt(companyId),
        ...(filter?.branchId ? { branchId: BigInt(filter.branchId) } : {}),
        ...(filter?.status ? { status: filter.status as Prisma.EnumSalesReturnStatusFilter } : {}),
        ...(trimmedSearch
          ? {
              OR: [
                { returnNumber: { contains: trimmedSearch, mode: 'insensitive' } },
                {
                  originalSalesInvoice: {
                    invoiceNumber: { contains: trimmedSearch, mode: 'insensitive' },
                  },
                },
                {
                  customer: {
                    name: { contains: trimmedSearch, mode: 'insensitive' },
                  },
                },
                {
                  refundRequest: {
                    refundNumber: { contains: trimmedSearch, mode: 'insensitive' },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        originalSalesInvoice: { select: { id: true, invoiceNumber: true } },
        customer: { select: { id: true, name: true } },
        refundRequest: {
          select: {
            id: true,
            refundNumber: true,
            status: true,
            paymentStatus: true,
            inventoryStatus: true,
            totalAmount: true,
            approvedAmount: true,
            refundedAmount: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: filter?.limit ?? 50,
    });

    return rows.map((r) => ({
      id: r.id.toString(),
      returnNumber: r.returnNumber,
      originalSalesInvoiceId: r.originalSalesInvoiceId.toString(),
      originalInvoiceNumber: r.originalSalesInvoice?.invoiceNumber ?? '',
      customerId: r.customerId ? r.customerId.toString() : null,
      customerName: r.customer?.name ?? 'Walk-In Customer',
      returnDate: r.returnDate.toISOString(),
      status: r.status,
      totalRefundAmount: formatDecimal4(r.totalRefundAmount.toString()),
      isRefunded: r.isRefunded,
      createdByEmployeeId: r.createdByEmployeeId.toString(),
      rejectionReason: r.rejectionReason ?? null,
      refund: r.refundRequest
        ? {
            id: r.refundRequest.id.toString(),
            refundNumber: r.refundRequest.refundNumber,
            status: r.refundRequest.status,
            paymentStatus: r.refundRequest.paymentStatus,
            inventoryStatus: r.refundRequest.inventoryStatus,
            totalAmount: formatDecimal4(r.refundRequest.totalAmount.toString()),
            approvedAmount: formatDecimal4(r.refundRequest.approvedAmount.toString()),
            refundedAmount: formatDecimal4(r.refundRequest.refundedAmount.toString()),
            updatedAt: r.refundRequest.updatedAt.toISOString(),
          }
        : null,
    }));
  }
}

export const posReturnsService = new PosReturnsService();
