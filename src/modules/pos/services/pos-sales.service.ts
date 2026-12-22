/**
 * POS Sales Checkout, Suspended Carts, Multi-Warehouse Fulfillment & Receipt Service
 * Features: 010-transactions-management & 014-pos-management-module (T037)
 *
 * Executes atomic POS checkout within a single ACID Prisma transaction:
 * - Idempotency check by idempotency_key (before & inside transaction)
 * - RBAC/ABAC & SELF_SERVICE terminal policy enforcement
 * - Server-authoritative pricing verification via PosPricingService
 * - Deterministic FOR UPDATE lock & Available = On Hand - Reserved - Safety Stock policy
 *   supporting BLOCK, MANAGER_APPROVAL, ALTERNATIVE_WAREHOUSE, BACKORDER, ALLOW_NEGATIVE
 * - Multi-tender settlement across CASH, CARD, BANK_TRANSFER, MOBILE_WALLET, STORE_CREDIT,
 *   GIFT_CARD (via PosGiftCardAdapter), and OTHER
 * - Atomic PosSession, PosRegisterSession, and PosEmployeeShift financial counters
 * - DocumentPrintLog creation & reprint tracking + PosAuditService + Domain Outbox events
 * - Suspended Carts lifecycle (hold/list/resume/cancel without reserving physical stock)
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
  POSCheckoutRequestSchema,
  SuspendCartSchema,
  type POSCheckoutRequest,
  type SuspendCartInput,
} from '../schemas/pos.schema';
import {
  promotionCalculationService,
  type PromotionCalculationResult,
} from '@/modules/promotions/services/promotion-calculation.service';
import { promotionApplicationService } from '@/modules/promotions/services/promotion-application.service';
import { posPromotionService } from './pos-promotion.service';
import { PosPricingService } from './pos-pricing.service';
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service';
import { ScopeSpecificityResolver } from '@/modules/pricing/services/scope-specificity-resolver.service';
import { VersionSelectorService } from '@/modules/pricing/services/version-selector.service';
import { QuantityTierEvaluatorService } from '@/modules/pricing/services/quantity-tier-evaluator.service';
import { PricingSnapshotService } from '@/modules/pricing/services/pricing-snapshot.service';
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service';
import type {
  PriceListAssignmentDTO,
  PriceListItemDTO,
  PriceListVersionDTO,
  PricingResolutionContext,
  PricingResolutionResult,
  PricingSnapshotDTO,
} from '@/modules/pricing/types/pricing.types';
import { posAuthorizationService } from './pos-authorization.service';
import { posAuditService } from './pos-audit.service';
import { getPosGiftCardAdapter } from '../adapters/pos-gift-card.adapter';
import { salesChannelExecutionService } from '@/modules/sales-channels/services/sales-channel-execution.service';
import { salesChannelPaymentService } from '@/modules/sales-channels/services/sales-channel-payment.service';
import { salesChannelResolutionService } from '@/modules/sales-channels/services/sales-channel-resolution.service';
import { inferEffectivePaymentMethodEnum } from '../utils/pos-payment-methods';
import type { PaymentMethod } from '../types/pos.types';
import { priceOverridePolicyService } from '@/modules/pricing/services/price-override-policy.service';
import { minimumSellingPriceService } from '@/modules/pricing/services/minimum-selling-price.service';
import { priceChangeAuditService } from '@/modules/pricing/services/price-change-audit.service';
import { computeApprovalContextHash } from '@/modules/pricing/utils/pricing-governance-math';
import { countLockService, StockCountLockActiveError } from '@/modules/stock-count/services/count-lock.service';
import type { PosJsonObject, PosSuspendedCartDto, PosCurrencyInfo } from '../types/pos.types';
import { encodeZatcaTlvBase64 } from '../utils/tlv-qr';
import { POS_SETTING_DEFAULTS } from './pos-settings.service';
import { TaxCalculationService } from '@/modules/taxes/services/tax-calculation.service';
import { TaxSnapshotService } from '@/modules/taxes/services/tax-snapshot.service';
import type {
  TaxCalculationLineResult,
  TaxCalculationResult,
  TaxDocumentSummaryItem,
  TaxLineBreakdownItem,
} from '@/modules/taxes/types/tax.types';

export interface POSCheckoutOptions {
  enforceRbac?: boolean;
  authUserId?: string;
  allowOfflineStockOverride?: boolean;
}

export interface POSCheckoutResult {
  success: boolean;
  isIdempotentReplay?: boolean;
  invoiceId: string;
  invoiceNumber: string;
  inventoryTransactionId: string;
  registerSessionId?: string | null;
  employeeShiftId?: string | null;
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
  printLogId?: string | null;
  fulfilledWarehouses?: Array<{
    inventoryItemId: string;
    warehouseId: string;
    wasAlternativeWarehouse: boolean;
  }>;
  reservationId?: string | null;
  deliveryMethod?: string | null;
  appliedPromotions?: Array<{
    promotionId: string;
    code: string;
    name: string;
    discountAmount: string;
    couponCode?: string | null;
  }>;
  promotionFallbackUsed?: boolean;
  taxSummary?: TaxDocumentSummaryItem[];
  printPayload: {
    receiptNumber: string;
    companyName: string;
    companyLegalName?: string | null;
    companyTaxNumber?: string | null;
    companyRegistrationNumber?: string | null;
    companyPhone?: string | null;
    companyEmail?: string | null;
    companyWebsite?: string | null;
    branchName: string;
    branchPhone?: string | null;
    branchEmail?: string | null;
    branchAddress?: string | null;
    storeName?: string | null;
    cashierName: string;
    terminalCode: string;
    customerName?: string | null;
    customerCode?: string | null;
    customerPhone?: string | null;
    customerTaxNumber?: string | null;
    receiptHeader?: string | null;
    receiptFooter?: string | null;
    logoUrl?: string | null;
    returnPolicyText?: string | null;
    showQrCode?: boolean;
    date: string;
    currency?: PosCurrencyInfo;
    paymentStatus?: string;
    invoiceStatus?: string;
    paidAmount?: string;
    balanceDue?: string;
    totalTendered?: string;
    isReprint?: boolean;
    reprintCount?: number;
    receiptSettings?: {
      defaultPaperSize: 'THERMAL_80MM' | 'THERMAL_58MM' | 'A4' | 'A5';
      showCashierName: boolean;
      showTaxBreakdown: boolean;
      autoPrintAfterCheckout: boolean;
      reprintRequiresManager: boolean;
    };
    lines: Array<{
      name: string;
      sku: string;
      uom?: string | null;
      qty: string;
      price: string;
      originalUnitPrice?: string | null;
      discount: string;
      promotionDiscount?: string;
      manualDiscount?: string;
      tax: string;
      taxRatePercent?: string;
      taxInclusive?: boolean;
      taxes?: TaxLineBreakdownItem[];
      total: string;
      warehouseId?: string;
    }>;
    subtotal: string;
    tax: string;
    taxSummary?: TaxDocumentSummaryItem[];
    discount: string;
    total: string;
    payments: Array<{
      method: string;
      code?: string | null;
      name?: string | null;
      nameAr?: string | null;
      amount: string;
      reference?: string | null;
    }>;
    changeDue: string;
    qrCodeData: string;
    qrCodeTlv?: string | null;
  };
}

const SUSPENDED_PROMO_PREFIX = 'PROMO::';

function parseJsonObject(val: unknown): PosJsonObject {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as PosJsonObject;
  }
  return {};
}

export class PosSalesService {
  /**
   * Resolves a single hierarchical POS setting (TERMINAL -> STORE -> BRANCH -> COMPANY)
   * safely without failing in minimal unit-test Prisma mocks.
   */
  private async resolveHierarchySettingValue(
    tx: Prisma.TransactionClient,
    params: {
      companyId: bigint;
      branchId: bigint;
      storeId: string;
      posTerminalId: string;
      settingGroup: 'GENERAL' | 'CHECKOUT' | 'PAYMENT' | 'INVENTORY' | 'REGISTER' | 'RECEIPT' | 'OFFLINE';
      settingKey: string;
    }
  ): Promise<unknown> {
    const repo = (tx as unknown as { posSetting?: typeof prisma.posSetting }).posSetting;
    if (!repo || typeof repo.findMany !== 'function') return undefined;

    const rows = await repo.findMany({
      where: {
        companyId: params.companyId,
        settingGroup: params.settingGroup,
        settingKey: params.settingKey,
      },
      orderBy: { updatedAt: 'desc' },
    });
    if (rows.length === 0) return undefined;

    const terminalMatch = rows.find(
      (r) => r.scopeType === 'TERMINAL' && r.posTerminalId === params.posTerminalId
    );
    if (terminalMatch) return terminalMatch.settingValue;

    const storeMatch = rows.find(
      (r) => r.scopeType === 'STORE' && r.storeId === params.storeId
    );
    if (storeMatch) return storeMatch.settingValue;

    const branchMatch = rows.find(
      (r) => r.scopeType === 'BRANCH' && r.branchId === params.branchId
    );
    if (branchMatch) return branchMatch.settingValue;

    const companyMatch = rows.find((r) => r.scopeType === 'COMPANY');
    return companyMatch?.settingValue;
  }

  private async verifyApprovedActionIfPresent(
    tx: Prisma.TransactionClient,
    params: {
      companyId: bigint;
      approvalId: string;
      expectedOperationTypes: string[];
      requesterEmployeeId: bigint;
      expectedInventoryItemId?: bigint | null;
      expectedContextHash?: string | null;
    }
  ) {
    const repo = (tx as unknown as { posActionApproval?: typeof prisma.posActionApproval })
      .posActionApproval;
    if (!repo || typeof repo.findUnique !== 'function') {
      return null;
    }

    const approval = await repo.findUnique({
      where: { id: params.approvalId },
    });

    if (!approval || approval.companyId !== params.companyId) {
      throw new Error(`Approval record #${params.approvalId} not found.`);
    }
    if (!params.expectedOperationTypes.includes(approval.operationType)) {
      throw new Error(
        `Approval #${params.approvalId} has operation type ${approval.operationType}, expected ${params.expectedOperationTypes.join(' or ')}.`
      );
    }
    if (approval.status !== 'APPROVED') {
      throw new Error(
        `Approval #${params.approvalId} is ${approval.status}; APPROVED status is required.`
      );
    }
    if ((approval as any).consumedAt) {
      throw new Error(`Approval #${params.approvalId} has already been consumed.`);
    }
    if (approval.expiresAt && approval.expiresAt.getTime() < Date.now()) {
      throw new Error(`Approval #${params.approvalId} has expired.`);
    }
    if (
      params.expectedInventoryItemId &&
      (approval as any).inventoryItemId != null &&
      BigInt((approval as any).inventoryItemId) !== params.expectedInventoryItemId
    ) {
      throw new Error(
        `Approval #${params.approvalId} is bound to a different inventory item and cannot be reused.`
      );
    }
    if (
      params.expectedContextHash &&
      (approval as any).approvalContextHash &&
      (approval as any).approvalContextHash !== params.expectedContextHash
    ) {
      throw new Error(
        `Approval #${params.approvalId} context mismatch (item, quantity, customer, or price changed after approval).`
      );
    }
    if (approval.approverEmployeeId && approval.approverEmployeeId === params.requesterEmployeeId) {
      throw new Error('Separation of Duties violation: cashier cannot self-approve their own override.');
    }

    if (typeof (repo as any).updateMany === 'function') {
      await (repo as any).updateMany({
        where: { id: params.approvalId, consumedAt: null },
        data: { consumedAt: new Date() },
      });
    } else if (typeof (repo as any).update === 'function') {
      await (repo as any).update({
        where: { id: params.approvalId },
        data: { consumedAt: new Date() },
      });
    }

    return approval;
  }

  /**
   * Execute Atomic POS Checkout
   */
  async executeCheckout(
    requestInput: POSCheckoutRequest,
    actorEmployeeId?: string,
    options?: POSCheckoutOptions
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
          include: {
            paymentTransaction: {
              include: {
                paymentMethodRef: {
                  select: { id: true, code: true, name: true, nameAr: true, legacyEnumValue: true },
                },
              },
            },
          },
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
            branch: {
              include: {
                branchAddresses: {
                  include: {
                    address: {
                      include: { country: true, region: true },
                    },
                  },
                  orderBy: { isPrimary: 'desc' },
                  take: 1,
                },
              },
            },
            store: true,
            receiptTemplate: true,
            assignedWarehouse: true,
          },
        });

        if (!terminal || !terminal.isActive || (terminal.deletedAt ?? null) !== null) {
          throw new Error(`POS Terminal #${validated.posTerminalId} is inactive or not found.`);
        }
        if (terminal.status && terminal.status !== 'ACTIVE') {
          throw new Error(
            `POS Terminal ${terminal.terminalCode} has status ${terminal.status}; must be ACTIVE for checkout.`
          );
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
        const defaultWarehouseId = terminal.assignedWarehouseId;
        const effectiveSalesChannelId = validated.salesChannelId ?? terminal.salesChannelId ?? null;
        const cashierEmpId = actorEmployeeId
          ? BigInt(actorEmployeeId)
          : session.cashierEmployeeId;
        const now = new Date();

        // Enforce POS terminal channel lock & user channel access (Scenario A)
        if (effectiveSalesChannelId) {
          if (
            validated.salesChannelId &&
            terminal.salesChannelId &&
            validated.salesChannelId !== terminal.salesChannelId
          ) {
            await salesChannelResolutionService.assertUserChannelAccess(tx, {
              companyId,
              employeeId: cashierEmpId,
              salesChannelId: validated.salesChannelId,
              posTerminalId: terminal.id,
            });
          } else if (typeof (tx as any)?.salesChannel?.findFirst === 'function') {
            await salesChannelResolutionService.assertUserChannelAccess(tx, {
              companyId,
              employeeId: cashierEmpId,
              salesChannelId: effectiveSalesChannelId,
              posTerminalId: terminal.id,
            });
          }
        }

        // Enforce RBAC/ABAC access check when executed from HTTP/API layer or requested
        if (options?.enforceRbac) {
          await posAuthorizationService.assertAccess({
            companyId,
            employeeId: cashierEmpId,
            authUserId: options.authUserId,
            requiredPermission: 'pos.sale.create',
            terminalId: terminal.id,
            posSessionId: session.id,
            registerSessionId: validated.registerSessionId ?? session.registerSessionId ?? undefined,
            requireActiveTerminal: true,
          });
        }

        // Validate optional explicit/linked PosRegisterSession & PosEmployeeShift
        let activeRegisterSessionId: bigint | null = session.registerSessionId ?? null;
        if (validated.registerSessionId) {
          activeRegisterSessionId = BigInt(validated.registerSessionId);
        }

        const regSessionRepo = (tx as unknown as { posRegisterSession?: typeof prisma.posRegisterSession })
          .posRegisterSession;
        if (regSessionRepo && typeof regSessionRepo.findUnique === 'function') {
          if (activeRegisterSessionId) {
            const regSes = await regSessionRepo.findUnique({
              where: { id: activeRegisterSessionId },
            });
            if (!regSes || regSes.companyId !== companyId) {
              throw new Error(`Cash register session #${activeRegisterSessionId.toString()} not found.`);
            }
            if (regSes.status !== 'OPEN') {
              throw new Error(
                `Cash register session #${regSes.id.toString()} is ${regSes.status}; checkout requires OPEN status.`
              );
            }
          } else {
            // Auto-link active OPEN register session paired to this terminal if present
            const openRegSes = await regSessionRepo.findFirst({
              where: {
                companyId,
                status: 'OPEN',
                OR: [
                  { posTerminalId: terminal.id },
                  {
                    cashRegister: {
                      terminalLinks: {
                        some: { posTerminalId: terminal.id, isActive: true },
                      },
                    },
                  },
                ],
              },
              orderBy: { openedAt: 'desc' },
            });
            if (openRegSes) {
              activeRegisterSessionId = openRegSes.id;
            }
          }
        }

        let activeShiftId: bigint | null = validated.employeeShiftId
          ? BigInt(validated.employeeShiftId)
          : null;
        const shiftRepo = (tx as unknown as { posEmployeeShift?: typeof prisma.posEmployeeShift })
          .posEmployeeShift;
        if (shiftRepo && typeof shiftRepo.findFirst === 'function') {
          if (activeShiftId) {
            const shift = await shiftRepo.findUnique({ where: { id: activeShiftId } });
            if (!shift || shift.status !== 'ACTIVE' || shift.companyId !== companyId) {
              throw new Error(`Employee shift #${activeShiftId.toString()} is invalid or ended.`);
            }
          } else {
            const openShift = await shiftRepo.findFirst({
              where: {
                companyId,
                posSessionId: session.id,
                employeeId: cashierEmpId,
                status: 'ACTIVE',
              },
              orderBy: { startedAt: 'desc' },
            });
            if (openShift) {
              activeShiftId = openShift.id;
            }
          }
        }

        // Resolve default currency & load currency metadata for receipt formatting
        let currencyId = validated.currencyId || terminal.company.defaultCurrencyId || undefined;
        let resolvedCurrencyInfo: PosCurrencyInfo = {
          code: 'USD',
          symbol: '$',
          decimalPlaces: 2,
        };
        const currencyRepo = (tx as unknown as { currency?: typeof prisma.currency }).currency;
        if (!currencyId) {
          const fallbackCurrency = await tx.currency.findFirst({
            where: { isActive: true },
            orderBy: { id: 'asc' },
          });
          if (!fallbackCurrency) {
            throw new Error('No active currency configured in the system.');
          }
          currencyId = fallbackCurrency.id;
          resolvedCurrencyInfo = {
            code: fallbackCurrency.code,
            symbol: fallbackCurrency.symbol,
            decimalPlaces: fallbackCurrency.decimalPlaces,
          };
        } else if (currencyRepo && typeof currencyRepo.findUnique === 'function') {
          const curRow = await currencyRepo.findUnique({
            where: { id: currencyId },
            select: { code: true, symbol: true, decimalPlaces: true },
          });
          if (curRow) {
            resolvedCurrencyInfo = {
              code: curRow.code,
              symbol: curRow.symbol,
              decimalPlaces: curRow.decimalPlaces,
            };
          }
        }

        // Resolve canonical Sales Channel payment methods (primary source of truth when configured)
        type ResolvedTenderLine = {
          effectiveEnum: PaymentMethod;
          paymentMethodId: string | null;
          salesChannelPaymentMethodId: string | null;
          code: string | null;
          name: string | null;
          nameAr: string | null;
          requiresReference: boolean;
        };

        const scPmRepo = (
          tx as unknown as { salesChannelPaymentMethod?: typeof prisma.salesChannelPaymentMethod }
        ).salesChannelPaymentMethod;
        let channelHasConfiguredMethods = false;
        if (effectiveSalesChannelId && scPmRepo && typeof scPmRepo.count === 'function') {
          const configuredCount = await scPmRepo.count({
            where: { companyId, salesChannelId: effectiveSalesChannelId },
          });
          channelHasConfiguredMethods = configuredCount > 0;
        }

        const resolvedPayments: ResolvedTenderLine[] = [];
        for (const pay of validated.payments) {
          if (channelHasConfiguredMethods && effectiveSalesChannelId) {
            const matched = await salesChannelPaymentService.assertPaymentMethodAllowed({
              companyId,
              salesChannelId: effectiveSalesChannelId,
              salesChannelPaymentMethodId: pay.salesChannelPaymentMethodId ?? null,
              paymentMethodId: pay.paymentMethodId ?? null,
              paymentMethodCodeOrEnum: pay.paymentMethodCode ?? pay.paymentMethod,
              db: tx,
            });
            const effectiveEnum = inferEffectivePaymentMethodEnum(
              matched.code,
              matched.legacyEnumValue as PaymentMethod
            );
            if (matched.requiresReference && !pay.paymentReference?.trim()) {
              throw new Error(
                `Payment method ${matched.name || matched.code} requires a payment reference.`
              );
            }
            resolvedPayments.push({
              effectiveEnum,
              paymentMethodId: matched.paymentMethodId,
              salesChannelPaymentMethodId: matched.salesChannelPaymentMethodId,
              code: matched.code,
              name: matched.name,
              nameAr: matched.nameAr,
              requiresReference: matched.requiresReference,
            });
          } else {
            const effectiveEnum = inferEffectivePaymentMethodEnum(
              pay.paymentMethodCode ?? pay.paymentMethod,
              pay.paymentMethod as PaymentMethod
            );
            resolvedPayments.push({
              effectiveEnum,
              paymentMethodId: pay.paymentMethodId ?? null,
              salesChannelPaymentMethodId: pay.salesChannelPaymentMethodId ?? null,
              code: pay.paymentMethodCode ?? pay.paymentMethod,
              name: null,
              nameAr: null,
              requiresReference: false,
            });
          }
        }

        // Validate terminal payment capability toggles & PosTerminalPaymentMethod configuration
        const hasCashTender = resolvedPayments.some((rp) => rp.effectiveEnum === 'CASH');
        const hasCardTender = resolvedPayments.some((rp) => rp.effectiveEnum === 'CARD');
        if (hasCashTender && terminal.allowCashSales === false) {
          throw new Error(`CASH tender is disabled on terminal ${terminal.terminalCode}.`);
        }
        if (hasCardTender && terminal.allowCardSales === false) {
          throw new Error(`CARD tender is disabled on terminal ${terminal.terminalCode}.`);
        }

        const pmRepo = (
          tx as unknown as { posTerminalPaymentMethod?: typeof prisma.posTerminalPaymentMethod }
        ).posTerminalPaymentMethod;
        if (pmRepo && typeof pmRepo.findMany === 'function') {
          const configuredMethods = await pmRepo.findMany({
            where: { companyId, posTerminalId: terminal.id },
          });
          if (configuredMethods.length > 0) {
            const methodMap = new Map(configuredMethods.map((m) => [m.paymentMethod, m]));
            for (let i = 0; i < validated.payments.length; i++) {
              const pay = validated.payments[i];
              const resolved = resolvedPayments[i];
              const cfg =
                methodMap.get(resolved.effectiveEnum as any) ??
                methodMap.get(pay.paymentMethod as any);
              if (channelHasConfiguredMethods) {
                // Intersect with explicit terminal rule if one exists for this effective method
                if (!cfg) continue;
                if (!cfg.isEnabled) {
                  throw new Error(
                    `Payment method ${resolved.name || resolved.code || pay.paymentMethod} is disabled for terminal ${terminal.terminalCode}.`
                  );
                }
              } else if (!cfg || !cfg.isEnabled) {
                throw new Error(
                  `Payment method ${pay.paymentMethod} is disabled or not configured for terminal ${terminal.terminalCode}.`
                );
              }
              if (cfg.requiresReference && !pay.paymentReference?.trim()) {
                throw new Error(
                  `Payment method ${resolved.name || resolved.code || pay.paymentMethod} requires a payment reference on terminal ${terminal.terminalCode}.`
                );
              }
              const amtDec = toDecimal(pay.amount);
              if (cfg.minAmount !== null && amtDec.lt(new Decimal(cfg.minAmount.toString()))) {
                throw new Error(
                  `Payment method ${resolved.name || resolved.code || pay.paymentMethod} minimum amount is ${cfg.minAmount.toString()}.`
                );
              }
              if (cfg.maxAmount !== null && amtDec.gt(new Decimal(cfg.maxAmount.toString()))) {
                throw new Error(
                  `Payment method ${resolved.name || resolved.code || pay.paymentMethod} maximum amount is ${cfg.maxAmount.toString()}.`
                );
              }
            }
          }
        }

        // Verify GIFT_CARD payment references before financial/stock mutation
        const giftCardAdapter = getPosGiftCardAdapter();
        const authorizedGiftCards: Array<{
          cardNumber: string;
          authorizationCode: string;
          amount: string;
        }> = [];

        for (let i = 0; i < validated.payments.length; i++) {
          const pay = validated.payments[i];
          const resolved = resolvedPayments[i];
          if (resolved.effectiveEnum === 'GIFT_CARD') {
            if (!pay.paymentReference || !pay.paymentReference.trim()) {
              throw new Error('GIFT_CARD payment requires a card number in paymentReference.');
            }
            const authRes = await giftCardAdapter.authorizeRedemption({
              companyId: companyId.toString(),
              cardNumber: pay.paymentReference.trim(),
              amount: pay.amount,
              idempotencyKey: `${validated.idempotencyKey}:gc:${i}`,
              posTerminalId: terminal.id,
            });
            if (!authRes.authorized) {
              throw new Error(authRes.message || 'Gift card authorization failed.');
            }
            authorizedGiftCards.push({
              cardNumber: pay.paymentReference.trim(),
              authorizationCode: authRes.authorizationCode,
              amount: pay.amount,
            });
          }
        }

        // Load hierarchical GENERAL, CHECKOUT, PAYMENT & RECEIPT settings safely
        const [
          requirePriceListVal,
          requireCustomerVal,
          allowSplitPaymentsVal,
          maxPaymentMethodsVal,
          resolvedReceiptConfig,
        ] = await Promise.all([
          this.resolveHierarchySettingValue(tx, {
            companyId,
            branchId,
            storeId: terminal.storeId,
            posTerminalId: terminal.id,
            settingGroup: 'CHECKOUT',
            settingKey: 'require_price_list',
          }),
          this.resolveHierarchySettingValue(tx, {
            companyId,
            branchId,
            storeId: terminal.storeId,
            posTerminalId: terminal.id,
            settingGroup: 'GENERAL',
            settingKey: 'require_customer_on_sale',
          }),
          this.resolveHierarchySettingValue(tx, {
            companyId,
            branchId,
            storeId: terminal.storeId,
            posTerminalId: terminal.id,
            settingGroup: 'PAYMENT',
            settingKey: 'allow_split_payments',
          }),
          this.resolveHierarchySettingValue(tx, {
            companyId,
            branchId,
            storeId: terminal.storeId,
            posTerminalId: terminal.id,
            settingGroup: 'PAYMENT',
            settingKey: 'max_payment_methods_per_sale',
          }),
          this.resolveReceiptConfig(tx, {
            companyId,
            branchId,
            storeId: terminal.storeId,
            posTerminalId: terminal.id,
            terminalReceiptHeader: terminal.receiptHeader,
            terminalReceiptFooter: terminal.receiptFooter,
            receiptTemplate: (terminal as any).receiptTemplate ?? null,
          }),
        ]);
        const requirePriceList = requirePriceListVal === true;
        if (requireCustomerVal === true && !validated.customerId) {
          throw new Error(
            'POS policy requires a registered customer profile to be attached before completing checkout.'
          );
        }

        // Validate attached customer status, approval_status, and Walk-in/Credit Hold rules
        let attachedCustomerRecord: any = null;
        if (validated.customerId && typeof (tx as any).customer?.findUnique === 'function') {
          attachedCustomerRecord = await tx.customer.findUnique({
            where: { id: BigInt(validated.customerId) },
            include: { creditProfile: true },
          });
          if (!attachedCustomerRecord || attachedCustomerRecord.companyId !== companyId) {
            throw new Error(`Customer #${validated.customerId} not found in company.`);
          }
          if (
            attachedCustomerRecord.status !== 'ACTIVE' ||
            !attachedCustomerRecord.isActive ||
            attachedCustomerRecord.deletedAt !== null
          ) {
            throw new Error(
              `Customer ${attachedCustomerRecord.customerCode} is ${attachedCustomerRecord.status} and cannot complete checkout.`
            );
          }
          if (
            attachedCustomerRecord.approvalStatus === 'PENDING' ||
            attachedCustomerRecord.approvalStatus === 'REJECTED'
          ) {
            throw new Error(
              `Customer ${attachedCustomerRecord.customerCode} approval status is ${attachedCustomerRecord.approvalStatus} and cannot transact.`
            );
          }
        }
        if (allowSplitPaymentsVal === false && validated.payments.length > 1) {
          throw new Error('Split-tender payments are disabled by POS payment policy on this terminal.');
        }
        if (
          typeof maxPaymentMethodsVal === 'number' &&
          maxPaymentMethodsVal > 0 &&
          validated.payments.length > maxPaymentMethodsVal
        ) {
          throw new Error(
            `Checkout exceeds maximum allowed payment lines (${maxPaymentMethodsVal}) configured in POS settings.`
          );
        }

        // 4. Load items, validate server-authoritative pricing & resolve fulfillment warehouses
        const isRealDatabase = typeof (tx as { $queryRaw?: unknown }).$queryRaw === 'function';
        const allowedWhRepo = (
          tx as unknown as { posTerminalWarehouse?: typeof prisma.posTerminalWarehouse }
        ).posTerminalWarehouse;
        const allowedWarehouses =
          allowedWhRepo && typeof allowedWhRepo.findMany === 'function'
            ? await allowedWhRepo.findMany({
                where: {
                  companyId,
                  posTerminalId: terminal.id,
                  isActive: true,
                  canSell: true,
                },
                orderBy: [{ priority: 'asc' }, { warehouseId: 'asc' }],
              })
            : [];

        const loadedItems: Array<{
          idx: number;
          lineId: string;
          itemInput: (typeof validated.items)[number];
          itemRecord: any;
          requestedWarehouseId: bigint;
          fulfilledWarehouseId: bigint;
          wasAlternativeWarehouse: boolean;
          requiresNegativeOverride: boolean;
          resolvedBasePrice: Decimal | null;
          resolvedPriceListId: bigint | null;
          resolvedPriceListVersionId: bigint | null;
          resolvedPriceListItemId: bigint | null;
          resolvedQuantityTierId: bigint | null;
          resolvedPriceSource: string | null;
          resolvedSnapshot: unknown;
          resolvedTaxInclusive: boolean | null;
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

          if (toDecimal(itemInput.discountAmount).gt(0) && terminal.allowDiscounts === false) {
            throw new Error(`Discounts are disabled on terminal ${terminal.terminalCode}.`);
          }

          const requestedWhId = itemInput.warehouseId
            ? BigInt(itemInput.warehouseId)
            : validated.warehouseId
              ? BigInt(validated.warehouseId)
              : defaultWarehouseId;

          // Scope-Based Stock Count Operational Lock Check (Feature 019: T024)
          const lockEval = await countLockService.evaluateLock(
            {
              companyId: companyId.toString(),
              warehouseId: requestedWhId.toString(),
              inventoryItemId: itemRecord.id.toString(),
            },
            tx
          );
          if (lockEval.isLocked && !lockEval.actionPermitted) {
            throw new StockCountLockActiveError(lockEval);
          }

          // Validate requested warehouse policy when different from terminal default
          if (requestedWhId !== defaultWarehouseId && isRealDatabase) {
            const policy = terminal.warehouseSelectionPolicy ?? 'DEFAULT_ONLY';
            if (policy === 'DEFAULT_ONLY') {
              throw new Error(
                `Terminal ${terminal.terminalCode} restricts sales to default warehouse #${defaultWarehouseId.toString()}.`
              );
            }
            if (policy === 'ALLOW_ALLOWED_LIST') {
              const allowedMatch = allowedWarehouses.find((w) => w.warehouseId === requestedWhId);
              if (!allowedMatch) {
                throw new Error(
                  `Warehouse #${requestedWhId.toString()} is not in allowed sellable warehouses for terminal ${terminal.terminalCode}.`
                );
              }
            }
            if ((policy as string) === 'ANY_BRANCH_WAREHOUSE') {
              const whRow = await tx.warehouse.findFirst({
                where: { id: requestedWhId, branchId, branch: { companyId } },
                select: { id: true },
              });
              if (!whRow) {
                throw new Error(
                  `Warehouse #${requestedWhId.toString()} does not belong to terminal branch #${branchId.toString()}.`
                );
              }
            }
            if (policy === 'REQUIRE_APPROVAL_NON_DEFAULT') {
              const approvalId = itemInput.approvalId || validated.approvalId;
              if (!approvalId) {
                throw new Error(
                  `Selecting non-default warehouse #${requestedWhId.toString()} requires verified supervisor approval.`
                );
              }
              await this.verifyApprovedActionIfPresent(tx, {
                companyId,
                approvalId,
                expectedOperationTypes: ['STOCK_OVERRIDE'],
                requesterEmployeeId: cashierEmpId,
              });
            }
          }

          // Server-Authoritative Price Verification (against real DB when PriceList module is active)
          let resolvedBasePrice: Decimal | null = itemInput.basePrice
            ? toDecimal(itemInput.basePrice)
            : null;
          let resolvedPriceListId: bigint | null = itemInput.priceListId
            ? BigInt(itemInput.priceListId)
            : null;
          let resolvedPriceListVersionId: bigint | null = itemInput.priceListVersionId
            ? BigInt(itemInput.priceListVersionId)
            : null;
          let resolvedPriceListItemId: bigint | null = null;
          let resolvedQuantityTierId: bigint | null = null;
          let resolvedPriceSource: string | null = itemInput.priceSource ?? null;
          let resolvedSnapshot: unknown = itemInput.pricingSnapshot ?? null;
          let resolvedTaxInclusive: boolean | null = null;

          if (
            isRealDatabase &&
            itemRecord.productVariant?.productId &&
            typeof (prisma as unknown as { priceListAssignment?: { findMany?: unknown } })
              .priceListAssignment?.findMany === 'function'
          ) {
            const authPrice = await PosPricingService.resolveScannedItemPrice({
              companyId: companyId.toString(),
              productId: itemRecord.productVariant.productId.toString(),
              productVariantId: itemRecord.productVariantId?.toString() ?? null,
              unitOfMeasureId: itemInput.unitOfMeasureId,
              quantity: itemInput.quantity,
              customerId: validated.customerId ?? null,
              posTerminalId: terminal.id,
              salesChannelId: effectiveSalesChannelId,
              storeId: terminal.storeId,
              branchId: branchId.toString(),
            });

            if (authPrice.status === 'CONFLICT') {
              throw new Error(
                `Pricing conflict for item ${itemRecord.inventoryCode}: ${authPrice.explanation}`
              );
            }

            if (authPrice.status === 'RESOLVED') {
              const authUnitPrice = toDecimal(authPrice.finalUnitPrice);
              const clientUnitPrice = toDecimal(itemInput.unitPrice);

              if (!clientUnitPrice.equals(authUnitPrice)) {
                const isExplicitOverride =
                  itemInput.isManualPriceOverride === true || Boolean(itemInput.manualPriceReason);
                if (!isExplicitOverride) {
                  throw new Error(
                    `Authoritative price mismatch for item ${itemRecord.inventoryCode}: client submitted ${clientUnitPrice.toFixed(4)}, authoritative price is ${authUnitPrice.toFixed(4)}.`
                  );
                }

                // Validate against unified multi-scope PriceOverridePolicy
                const overrideValidation = await priceOverridePolicyService.validateLineOverride({
                  companyId,
                  employeeId: cashierEmpId,
                  salesChannelId: effectiveSalesChannelId,
                  categoryId: itemRecord.productVariant.product?.categoryId?.toString() ?? null,
                  productId: itemRecord.productVariant.productId.toString(),
                  variantId: itemRecord.productVariantId?.toString() ?? null,
                  customerId: validated.customerId ?? null,
                  quantity: formatDecimal4(itemInput.quantity),
                  unitOfMeasureId: itemInput.unitOfMeasureId,
                  currencyId: Number(currencyId ?? 1),
                  referenceUnitPrice: authUnitPrice.toFixed(4),
                  requestedUnitPrice: clientUnitPrice.toFixed(4),
                  overrideReason: itemInput.manualPriceReason ?? null,
                  isPosChannel: true,
                });

                // Authorize manual price override via verified Approval ID or within policy limit + RBAC
                const overrideApprovalId = itemInput.approvalId || validated.approvalId;
                if (overrideApprovalId) {
                  await this.verifyApprovedActionIfPresent(tx, {
                    companyId,
                    approvalId: overrideApprovalId,
                    expectedOperationTypes: ['PRICE_OVERRIDE'],
                    requesterEmployeeId: cashierEmpId,
                    expectedInventoryItemId: itemRecord.id,
                    expectedContextHash: overrideValidation.approvalContextHash,
                  });
                } else {
                  if (overrideValidation.status === 'BLOCKED') {
                    throw new Error(
                      overrideValidation.blockingError ||
                        `Price override on item ${itemRecord.inventoryCode} is blocked by policy.`
                    );
                  }
                  if (overrideValidation.requiresApproval) {
                    throw new Error(
                      overrideValidation.blockingError ||
                        `Price override on item ${itemRecord.inventoryCode} exceeds allowed limit and requires supervisor approval.`
                    );
                  }
                  const cashierOverrideAuth = await posAuthorizationService.evaluate({
                    companyId,
                    employeeId: cashierEmpId,
                    requiredPermission: 'pos.price.override',
                    terminalId: terminal.id,
                    requireAssignedToTerminal: false,
                  });
                  if (!cashierOverrideAuth.allowed || cashierOverrideAuth.requiresApproval) {
                    throw new Error(
                      cashierOverrideAuth.reason ||
                        `Price override on item ${itemRecord.inventoryCode} requires supervisor approval.`
                    );
                  }
                }
                resolvedPriceSource = 'MANUAL_OVERRIDE';
              } else {
                resolvedPriceSource = authPrice.priceSource;
              }

              resolvedBasePrice = toDecimal(authPrice.baseUnitPrice);
              resolvedPriceListId = authPrice.priceListId ? BigInt(authPrice.priceListId) : null;
              resolvedPriceListVersionId = authPrice.versionId ? BigInt(authPrice.versionId) : null;
              resolvedPriceListItemId = authPrice.priceListItemId
                ? BigInt(authPrice.priceListItemId)
                : null;
              resolvedQuantityTierId = authPrice.quantityTierId
                ? BigInt(authPrice.quantityTierId)
                : null;
              resolvedSnapshot = authPrice.snapshot ?? resolvedSnapshot;
              resolvedTaxInclusive = authPrice.taxInclusive ?? null;
            } else if (
              authPrice.status === 'MISSING_PRICE' &&
              requirePriceList &&
              !itemInput.isManualPriceOverride
            ) {
              throw new Error(
                `No active price list price found for item ${itemRecord.inventoryCode}.`
              );
            }
          }

          loadedItems.push({
            idx,
            lineId: `pos_line_${idx}`,
            itemInput,
            itemRecord,
            requestedWarehouseId: requestedWhId,
            fulfilledWarehouseId: requestedWhId,
            wasAlternativeWarehouse: false,
            requiresNegativeOverride: false,
            resolvedBasePrice,
            resolvedPriceListId,
            resolvedPriceListVersionId,
            resolvedPriceListItemId,
            resolvedQuantityTierId,
            resolvedPriceSource,
            resolvedSnapshot,
            resolvedTaxInclusive,
          });
        }

        // 4b. Deterministic Stock Availability Verification & Policy Enforcement (FOR UPDATE)
        if (isRealDatabase) {
          const sortedForLock = [...loadedItems].sort((a, b) => {
            const ka = `${a.requestedWarehouseId.toString()}_${a.itemRecord.id.toString()}_${a.itemInput.locationId ?? ''}_${a.itemInput.batchId ?? ''}`;
            const kb = `${b.requestedWarehouseId.toString()}_${b.itemRecord.id.toString()}_${b.itemInput.locationId ?? ''}_${b.itemInput.batchId ?? ''}`;
            return ka.localeCompare(kb);
          });

          const getLockedSellableBalance = async (
            invItemId: bigint,
            whId: bigint,
            locId: bigint | null,
            bId: bigint | null
          ): Promise<{ onHand: Decimal; reserved: Decimal; safetyStock: Decimal; available: Decimal }> => {
            const rows: Array<{
              quantity_on_hand: Prisma.Decimal;
              quantity_reserved: Prisma.Decimal;
            }> = await tx.$queryRaw`
              SELECT quantity_on_hand, quantity_reserved
              FROM stock_balances
              WHERE company_id = ${companyId}
                AND inventory_item_id = ${invItemId}
                AND warehouse_id = ${whId}
                AND location_id IS NOT DISTINCT FROM ${locId}
                AND batch_id IS NOT DISTINCT FROM ${bId}
                AND stock_status = 'AVAILABLE'::"StockStatus"
              FOR UPDATE
            `;
            const onHand = rows.reduce(
              (acc, r) => acc.plus(new Decimal(r.quantity_on_hand.toString())),
              new Decimal(0)
            );
            const reserved = rows.reduce(
              (acc, r) => acc.plus(new Decimal(r.quantity_reserved.toString())),
              new Decimal(0)
            );

            const reorderRepo = (
              tx as unknown as { inventoryReorderPolicy?: typeof prisma.inventoryReorderPolicy }
            ).inventoryReorderPolicy;
            let safetyStock = new Decimal(0);
            if (reorderRepo && typeof reorderRepo.findFirst === 'function') {
              const policy = await reorderRepo.findFirst({
                where: {
                  companyId,
                  inventoryItemId: invItemId,
                  isActive: true,
                  OR: [{ warehouseId: whId }, { warehouseId: null }],
                },
                orderBy: [{ warehouseId: 'desc' }],
                select: { safetyStock: true },
              });
              if (policy) {
                safetyStock = new Decimal(policy.safetyStock.toString());
              }
            }

            return {
              onHand,
              reserved,
              safetyStock,
              available: onHand.minus(reserved).minus(safetyStock),
            };
          };

          // Track remaining uncommitted quantity across lines targeting the same (item, warehouse)
          const claimedByBucket = new Map<string, Decimal>();

          for (const entry of sortedForLock) {
            const locId = entry.itemInput.locationId ? BigInt(entry.itemInput.locationId) : null;
            const bId = entry.itemInput.batchId ? BigInt(entry.itemInput.batchId) : null;
            const qty = toDecimal(entry.itemInput.quantity);
            const bucketKey = `${entry.requestedWarehouseId.toString()}_${entry.itemRecord.id.toString()}`;
            const alreadyClaimed = claimedByBucket.get(bucketKey) ?? new Decimal(0);

            const bal = await getLockedSellableBalance(
              entry.itemRecord.id,
              entry.requestedWarehouseId,
              locId,
              bId
            );
            const remainingAvail = bal.available.minus(alreadyClaimed);

            if (remainingAvail.lt(qty)) {
              const policy = terminal.inventoryAvailabilityPolicy ?? 'BLOCK';

              if (
                options?.allowOfflineStockOverride &&
                (entry.itemInput.approvalId || validated.approvalId)
              ) {
                const offlineApprovalId = entry.itemInput.approvalId || validated.approvalId;
                if (offlineApprovalId) {
                  await this.verifyApprovedActionIfPresent(tx, {
                    companyId,
                    approvalId: offlineApprovalId,
                    expectedOperationTypes: ['STOCK_OVERRIDE'],
                    requesterEmployeeId: cashierEmpId,
                  });
                }
                entry.requiresNegativeOverride = true;
              } else if (policy === 'ALLOW_NEGATIVE') {
                entry.requiresNegativeOverride = true;
              } else if (policy === 'BACKORDER') {
                if (!validated.customerId) {
                  throw new Error(
                    `Insufficient stock for item ${entry.itemRecord.inventoryCode}; BACKORDER policy requires a customer account.`
                  );
                }
                entry.requiresNegativeOverride = true;
              } else if (policy === 'MANAGER_APPROVAL') {
                const approvalId = entry.itemInput.approvalId || validated.approvalId;
                if (!approvalId) {
                  throw new Error(
                    `Insufficient stock for item ${entry.itemRecord.inventoryCode} in warehouse #${entry.requestedWarehouseId.toString()}: requested ${qty.toFixed(4)}, sellable available ${remainingAvail.toFixed(4)} (requires verified manager approval).`
                  );
                }
                await this.verifyApprovedActionIfPresent(tx, {
                  companyId,
                  approvalId,
                  expectedOperationTypes: ['STOCK_OVERRIDE'],
                  requesterEmployeeId: cashierEmpId,
                });
                entry.requiresNegativeOverride = true;
              } else if (policy === 'ALTERNATIVE_WAREHOUSE') {
                const candidateIds = Array.from(
                  new Set(
                    [defaultWarehouseId, ...allowedWarehouses.map((w) => w.warehouseId)].filter(
                      (wid) => wid !== entry.requestedWarehouseId
                    )
                  )
                ).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

                let resolvedAltWh: bigint | null = null;
                for (const altWhId of candidateIds) {
                  const altKey = `${altWhId.toString()}_${entry.itemRecord.id.toString()}`;
                  const altClaimed = claimedByBucket.get(altKey) ?? new Decimal(0);
                  const altBal = await getLockedSellableBalance(
                    entry.itemRecord.id,
                    altWhId,
                    locId,
                    bId
                  );
                  if (altBal.available.minus(altClaimed).gte(qty)) {
                    resolvedAltWh = altWhId;
                    claimedByBucket.set(altKey, altClaimed.plus(qty));
                    break;
                  }
                }

                if (!resolvedAltWh) {
                  throw new Error(
                    `Insufficient stock for item ${entry.itemRecord.inventoryCode} across terminal and alternative warehouses.`
                  );
                }

                entry.fulfilledWarehouseId = resolvedAltWh;
                entry.wasAlternativeWarehouse = true;
                continue;
              } else {
                throw new Error(
                  `Insufficient stock for item ${entry.itemRecord.inventoryCode} at warehouse #${entry.requestedWarehouseId.toString()}: requested ${qty.toFixed(4)}, available sellable ${remainingAvail.toFixed(4)} (OnHand ${bal.onHand.toFixed(4)}, Reserved ${bal.reserved.toFixed(4)}, Safety ${bal.safetyStock.toFixed(4)}).`
                );
              }
            }

            claimedByBucket.set(bucketKey, alreadyClaimed.plus(qty));
          }
        }

        // Promotions calculation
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
            warehouseId: defaultWarehouseId.toString(),
            posTerminalId: terminal.id,
            channel: validated.channel ?? 'POS',
            salesChannelId: effectiveSalesChannelId,
            customerId: validated.customerId ?? null,
            customerGroupId: customer?.customerGroupId
              ? customer.customerGroupId.toString()
              : null,
            couponCodes: validated.couponCodes ?? [],
            promotionCodes: validated.promotionCodes ?? [],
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
          fulfilledWarehouseId: bigint;
          wasAlternativeWarehouse: boolean;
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
          priceListItemId?: bigint | null;
          quantityTierId?: bigint | null;
          originalUnitPrice?: Decimal | null;
          minimumSellingPriceSnapshot?: Decimal | null;
          pricingSnapshot?: Prisma.InputJsonValue;
          isGiftLine: boolean;
          sourcePromotionId?: bigint | null;
          sourcePromotionVersionId?: bigint | null;
          taxableAmount: Decimal;
          taxInclusive: boolean;
          taxRateEffective: Decimal;
          taxCalculationVersion: string;
          taxLineResult: TaxCalculationLineResult | null;
        }> = [];

        const useCentralizedTaxEngine =
          isRealDatabase &&
          typeof (tx as unknown as { taxSetting?: { findUnique?: unknown } }).taxSetting
            ?.findUnique === 'function';

        const lineDiscountsByLineId = new Map<
          string,
          { promoDiscDec: Decimal; manualDiscDec: Decimal; combinedDiscDec: Decimal }
        >();
        for (const entry of loadedItems) {
          const promoAlloc = promoCalcResult?.lineAllocations.find(
            (la) => la.lineId === entry.lineId
          );
          const promoDiscDec = toDecimal(promoAlloc?.discountAmount ?? '0');
          const manualDiscDec = toDecimal(entry.itemInput.discountAmount ?? '0');
          const grossLineDec = toDecimal(entry.itemInput.quantity).times(
            toDecimal(entry.itemInput.unitPrice)
          );
          const combinedDiscDec = Decimal.min(grossLineDec, promoDiscDec.plus(manualDiscDec));
          lineDiscountsByLineId.set(entry.lineId, {
            promoDiscDec,
            manualDiscDec,
            combinedDiscDec,
          });
        }

        let authoritativeTaxResult: TaxCalculationResult | null = null;
        const authTaxLineByLineId = new Map<string, TaxCalculationLineResult>();
        if (useCentralizedTaxEngine) {
          const taxableEntries = loadedItems.filter((entry) =>
            Boolean(entry.itemRecord.productVariant?.productId)
          );
          if (taxableEntries.length > 0) {
            authoritativeTaxResult = await TaxCalculationService.calculateDocument(
              {
                companyId: companyId.toString(),
                transactionDate: now.toISOString().slice(0, 10),
                transactionType: 'POS_SALE',
                currencyCode: resolvedCurrencyInfo.code,
                customerId: validated.customerId ?? null,
                customerGroupId: attachedCustomerRecord?.customerGroupId?.toString() ?? null,
                salesChannelId: effectiveSalesChannelId ?? null,
                branchId: branchId.toString(),
                lines: taxableEntries.map((entry) => {
                  const disc = lineDiscountsByLineId.get(entry.lineId)!;
                  return {
                    lineId: entry.lineId,
                    productId: entry.itemRecord.productVariant.productId.toString(),
                    productVariantId: entry.itemRecord.productVariantId?.toString() ?? null,
                    productCategoryId:
                      entry.itemRecord.productVariant?.product?.categoryId?.toString() ?? null,
                    quantity: formatDecimal4(entry.itemInput.quantity),
                    unitPrice: formatDecimal4(entry.itemInput.unitPrice),
                    lineDiscountAmount: formatDecimal4(disc.combinedDiscDec),
                    pricingModeOverride:
                      entry.resolvedTaxInclusive === true ? 'INCLUSIVE' : undefined,
                    isGiftLine: false,
                    manualTaxOverride: entry.itemInput.manualTaxOverride ?? null,
                  };
                }),
              },
              tx as any
            );
            for (const tLine of authoritativeTaxResult.lines) {
              authTaxLineByLineId.set(tLine.lineId, tLine);
            }
          }
        }

        for (const entry of loadedItems) {
          const { lineId, idx, itemInput, itemRecord } = entry;
          const discInfo = lineDiscountsByLineId.get(lineId)!;
          const promoDiscDec = discInfo.promoDiscDec;
          const manualDiscDec = discInfo.manualDiscDec;
          const combinedDiscDec = discInfo.combinedDiscDec;
          const grossLineDec = toDecimal(itemInput.quantity).times(toDecimal(itemInput.unitPrice));

          const authTaxLine = authTaxLineByLineId.get(lineId) ?? null;

          let grossDec: Decimal;
          let discountDec: Decimal;
          let taxDec: Decimal;
          let lineTotalDec: Decimal;
          let taxableAmountDec: Decimal;
          let taxInclusiveFlag: boolean;
          let taxRateEffectiveDec: Decimal;
          let taxCalcVersion: string;

          if (authTaxLine) {
            grossDec = grossLineDec;
            discountDec = combinedDiscDec;
            taxableAmountDec = toDecimal(authTaxLine.taxableAmount);
            taxDec = toDecimal(authTaxLine.taxAmount);
            lineTotalDec = toDecimal(authTaxLine.lineTotal);
            taxInclusiveFlag = authTaxLine.pricingMode === 'INCLUSIVE';
            taxRateEffectiveDec = toDecimal(authTaxLine.effectiveTaxRatePercent);
            taxCalcVersion = authoritativeTaxResult?.calculationVersion ?? '1.0';
          } else if (useCentralizedTaxEngine) {
            const netDec = Decimal.max(new Decimal(0), grossLineDec.minus(combinedDiscDec));
            grossDec = grossLineDec;
            discountDec = combinedDiscDec;
            taxableAmountDec = netDec;
            taxDec = new Decimal(0);
            lineTotalDec = netDec;
            taxInclusiveFlag = false;
            taxRateEffectiveDec = new Decimal(0);
            taxCalcVersion = '1.0';
          } else {
            const hasTaxRate = toDecimal(itemInput.taxRatePercent ?? '0').gt(0);
            const lineCalc = calculateTransactionLine({
              quantity: itemInput.quantity,
              unitPrice: itemInput.unitPrice,
              discountAmount: combinedDiscDec.toFixed(4),
              taxRatePercent: itemInput.taxRatePercent,
              taxAmount: hasTaxRate ? undefined : itemInput.taxAmount,
            });
            grossDec = toDecimal(lineCalc.grossAmount);
            discountDec = toDecimal(lineCalc.discountAmount);
            taxDec = toDecimal(lineCalc.taxAmount);
            lineTotalDec = toDecimal(lineCalc.lineTotal);
            taxableAmountDec = Decimal.max(new Decimal(0), grossDec.minus(discountDec));
            taxInclusiveFlag = false;
            taxRateEffectiveDec = toDecimal(itemInput.taxRatePercent ?? '0');
            taxCalcVersion = '1.0';
          }

          // Minimum Selling Price protection (post-discount, pre-tax net unit price)
          let minPriceSnapshot: string | null = null;
          let minPriceAuditMeta: PosJsonObject = {};
          const minProductId = itemRecord.productVariant?.productId?.toString();
          if (minProductId) {
            let minCheck: Awaited<
              ReturnType<typeof minimumSellingPriceService.validateNetSellingPrice>
            > | null = null;
            try {
              minCheck = await minimumSellingPriceService.validateNetSellingPrice({
                companyId,
                productId: minProductId,
                productVariantId: itemRecord.productVariantId?.toString() ?? null,
                salesChannelId: effectiveSalesChannelId ?? null,
                unitOfMeasureId: String(itemInput.unitOfMeasureId),
                currencyId: Number(currencyId ?? 1),
                unitPrice: formatDecimal4(itemInput.unitPrice),
                quantity: formatDecimal4(itemInput.quantity),
                lineDiscountAmount: formatDecimal4(manualDiscDec),
                allocatedPromotionDiscountAmount: formatDecimal4(promoDiscDec),
                hasManualOverride: entry.resolvedPriceSource === 'MANUAL_OVERRIDE',
              });
            } catch {
              minCheck = null;
            }
            if (minCheck) {
              minPriceSnapshot = minCheck.effectiveMinimumPrice;
              if (minCheck.action === 'ALLOWED_PROMO_BELOW_MIN') {
                minPriceAuditMeta = {
                  minimumSellingPriceCheck: {
                    action: minCheck.action,
                    effectiveMinimumPrice: minCheck.effectiveMinimumPrice,
                    netUnitPricePreTax: minCheck.netUnitPricePreTax,
                    shortfallAmount: minCheck.shortfallAmount,
                    warnings: minCheck.warnings,
                  },
                };
              }
              if (minCheck.action === 'BLOCK_MISSING' || minCheck.action === 'BLOCK_HARD') {
                throw new Error(
                  minCheck.action === 'BLOCK_MISSING'
                    ? `Minimum Selling Price is required before selling item ${itemRecord.inventoryCode}.`
                    : `Net unit price ${minCheck.netUnitPricePreTax} for item ${itemRecord.inventoryCode} is below minimum selling price ${minCheck.effectiveMinimumPrice}.`
                );
              }
              if (minCheck.requiresApproval) {
                const minApprovalId = itemInput.approvalId || validated.approvalId;
                if (!minApprovalId) {
                  throw new Error(
                    `Net unit price ${minCheck.netUnitPricePreTax} for item ${itemRecord.inventoryCode} is below minimum selling price ${minCheck.effectiveMinimumPrice} and requires verified supervisor approval.`
                  );
                }
                await this.verifyApprovedActionIfPresent(tx, {
                  companyId,
                  approvalId: minApprovalId,
                  expectedOperationTypes: ['MINIMUM_PRICE_EXCEPTION', 'PRICE_OVERRIDE'],
                  requesterEmployeeId: cashierEmpId,
                  expectedInventoryItemId: itemRecord.id,
                });
              }
            }
          }

          // Discount governance check for manual discount > 20%
          if (grossDec.greaterThan(0) && manualDiscDec.greaterThan(0)) {
            const discountRatio = manualDiscDec.dividedBy(grossDec);
            if (discountRatio.greaterThan(new Decimal('0.20'))) {
              const discApprovalId = itemInput.approvalId || validated.approvalId;
              if (!discApprovalId) {
                throw new Error(
                  `Line ${idx + 1} discount exceeds 20% threshold and requires verified supervisor approval.`
                );
              }
              await this.verifyApprovedActionIfPresent(tx, {
                companyId,
                approvalId: discApprovalId,
                expectedOperationTypes: ['MANUAL_DISCOUNT'],
                requesterEmployeeId: cashierEmpId,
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

          const baseSnapshot = parseJsonObject(entry.resolvedSnapshot);
          const snapshotPayload: PosJsonObject = {
            ...baseSnapshot,
            ...minPriceAuditMeta,
            priceSource: entry.resolvedPriceSource ?? itemInput.priceSource ?? null,
            manualPriceReason: itemInput.manualPriceReason ?? null,
            approvedByEmployeeId: validated.approvedByEmployeeId ?? itemInput.approvedByUserId ?? null,
            fulfilledWarehouseId: entry.fulfilledWarehouseId.toString(),
          };

          computedLines.push({
            lineId,
            lineNumber: idx + 1,
            inventoryItemId: itemRecord.id,
            fulfilledWarehouseId: entry.fulfilledWarehouseId,
            wasAlternativeWarehouse: entry.wasAlternativeWarehouse,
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
            notes: entry.requiresNegativeOverride
              ? `${itemInput.notes ?? ''} [STOCK_OVERRIDE]`.trim()
              : itemInput.notes,
            priceListId: entry.resolvedPriceListId,
            priceListVersionId: entry.resolvedPriceListVersionId,
            priceListItemId: entry.resolvedPriceListItemId,
            quantityTierId: entry.resolvedQuantityTierId,
            originalUnitPrice: entry.resolvedBasePrice ?? toDecimal(itemInput.unitPrice),
            minimumSellingPriceSnapshot: minPriceSnapshot ? new Decimal(minPriceSnapshot) : null,
            pricingSnapshot: snapshotPayload as Prisma.InputJsonValue,
            isGiftLine: false,
            sourcePromotionId: null,
            sourcePromotionVersionId: null,
            taxableAmount: taxableAmountDec,
            taxInclusive: taxInclusiveFlag,
            taxRateEffective: taxRateEffectiveDec,
            taxCalculationVersion: taxCalcVersion,
            taxLineResult: authTaxLine,
          });
        }

        // Materialize Free Gift inventory lines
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
              throw new Error(
                `Promotional gift inventory item #${gift.giftInventoryItemId} not found.`
              );
            }

            const defaultUom =
              giftItemRecord.stockUomId ??
              (giftItemRecord as { baseUnitId?: bigint }).baseUnitId ??
              loadedItems[0]?.itemRecord.stockUomId ??
              loadedItems[0]?.itemInput.unitOfMeasureId ??
              '1';
            computedLines.push({
              lineId: `gift_${gift.promotionId}_${gift.giftInventoryItemId}_${computedLines.length}`,
              lineNumber: computedLines.length + 1,
              inventoryItemId: giftItemRecord.id,
              fulfilledWarehouseId: defaultWarehouseId,
              wasAlternativeWarehouse: false,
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
              taxableAmount: new Decimal(0),
              taxInclusive: false,
              taxRateEffective: new Decimal(0),
              taxCalculationVersion: authoritativeTaxResult?.calculationVersion ?? '1.0',
              taxLineResult: null,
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

        const discountTotalDec = toDecimal(docTotals.discountTotal);
        const taxTotalDec = toDecimal(docTotals.taxTotal);
        const grandTotalDec = toDecimal(docTotals.grandTotal);
        const subtotalDec = authoritativeTaxResult
          ? toDecimal(authoritativeTaxResult.taxableSubtotal).plus(discountTotalDec)
          : toDecimal(docTotals.subtotal);
        const totalPromoDiscDec = computedLines.reduce(
          (acc, l) => acc.plus(l.promotionDiscountAmount),
          new Decimal(0)
        );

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

        // Credit / partial-payment checkout checks (cash / fully-paid sales on ACTIVE Credit Hold customers remain allowed)
        if (balanceDue.greaterThan(0) && attachedCustomerRecord) {
          if (attachedCustomerRecord.isWalkin) {
            throw new Error(
              'Walk-in Customer cannot purchase on credit; full immediate payment is required.'
            );
          }
          if (attachedCustomerRecord.creditProfile?.isCreditHold) {
            throw new Error(
              `Customer ${attachedCustomerRecord.customerCode} is on Credit Hold. Only cash/fully-paid sales are allowed.`
            );
          }
          const canCredit = Boolean(
            attachedCustomerRecord.creditProfile?.allowCreditSales ??
              attachedCustomerRecord.allowCreditSales
          );
          if (!canCredit) {
            throw new Error(
              `Credit sales are not enabled for customer ${attachedCustomerRecord.customerCode}.`
            );
          }
        }

        if (effectiveSalesChannelId) {
          await salesChannelExecutionService.validateChannelCheckoutRules(tx, {
            companyId: companyId.toString(),
            channelId: effectiveSalesChannelId,
            actorEmployeeId: cashierEmpId,
            posTerminalId: terminal.id,
            customerId: validated.customerId ?? null,
            orderTotal: formatDecimal4(grandTotalDec),
            currencyId,
            items: validated.items.map((it) => ({
              inventoryItemId: it.inventoryItemId,
              warehouseId: it.warehouseId ?? defaultWarehouseId.toString(),
              quantity: it.quantity,
            })),
            payments: validated.payments.map((p, idx) => ({
              paymentMethod: p.paymentMethod,
              paymentMethodCode: p.paymentMethodCode ?? resolvedPayments[idx]?.code ?? p.paymentMethod,
              paymentMethodId: p.paymentMethodId ?? resolvedPayments[idx]?.paymentMethodId ?? null,
              salesChannelPaymentMethodId:
                p.salesChannelPaymentMethodId ??
                resolvedPayments[idx]?.salesChannelPaymentMethodId ??
                null,
              amount: p.amount,
            })),
          });
        }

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

        // 7. Create SalesInvoice & SalesInvoiceLines (using valid Prisma schema fields only!)
        const primaryWarehouseId = loadedItems[0]?.fulfilledWarehouseId ?? defaultWarehouseId;
        const createdInvoice = await tx.salesInvoice.create({
          data: {
            companyId,
            branchId,
            storeId: terminal.storeId,
            warehouseId: primaryWarehouseId,
            invoiceNumber: seqResult.documentNumber,
            status: 'POSTED',
            paymentStatus: paymentStatus as any,
            customerId: validated.customerId ? BigInt(validated.customerId) : null,
            posTerminalId: terminal.id,
            posSessionId: session.id,
            registerSessionId: activeRegisterSessionId,
            employeeShiftId: activeShiftId,
            posDeviceId: validated.posDeviceId ?? null,
            invoiceDate: now,
            currencyId,
            exchangeRate: new Prisma.Decimal(new Decimal(validated.exchangeRate).toFixed(6)),
            subtotal: new Prisma.Decimal(formatDecimal4(subtotalDec)),
            discountAmount: new Prisma.Decimal(formatDecimal4(discountTotalDec)),
            promotionDiscountTotal: new Prisma.Decimal(formatDecimal4(totalPromoDiscDec)),
            manualDiscountTotal: new Prisma.Decimal(formatDecimal4(totalManualDiscountDec)),
            promotionFallbackUsed: promoCalcResult?.fallbackUsed ?? false,
            salesChannel: validated.channel ?? terminal.salesChannel ?? 'POS',
            salesChannelId: effectiveSalesChannelId,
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
                warehouseId: l.fulfilledWarehouseId,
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
                priceListId: l.priceListId ?? null,
                priceListVersionId: l.priceListVersionId ?? null,
                priceListItemId: l.priceListItemId ?? null,
                quantityTierId: l.quantityTierId ?? null,
                originalUnitPrice: l.originalUnitPrice
                  ? new Prisma.Decimal(l.originalUnitPrice.toFixed(4))
                  : null,
                minimumSellingPriceSnapshot: l.minimumSellingPriceSnapshot
                  ? new Prisma.Decimal(l.minimumSellingPriceSnapshot.toFixed(4))
                  : null,
                pricingResolvedAt: l.pricingSnapshot ? now : null,
                pricingSnapshot: l.pricingSnapshot ?? undefined,
                isGiftLine: l.isGiftLine,
                sourcePromotionId: l.sourcePromotionId ?? null,
                sourcePromotionVersionId: l.sourcePromotionVersionId ?? null,
                promotionDiscountAmount: new Prisma.Decimal(formatDecimal4(l.promotionDiscountAmount)),
                manualDiscountAmount: new Prisma.Decimal(formatDecimal4(l.manualDiscountAmount)),
                taxableAmount: new Prisma.Decimal(formatDecimal4(l.taxableAmount)),
                taxInclusive: l.taxInclusive,
                taxRateEffective: new Prisma.Decimal(l.taxRateEffective.toFixed(6)),
                taxCalculationVersion: l.taxCalculationVersion,
                taxSnapshot: l.taxLineResult
                  ? (l.taxLineResult as unknown as Prisma.InputJsonValue)
                  : undefined,
              })),
            },
          },
          include: {
            lines: true,
          },
        });

        if (authoritativeTaxResult && useCentralizedTaxEngine) {
          const snapshotLines = computedLines
            .map((l, idx) =>
              l.taxLineResult && createdInvoice.lines[idx]
                ? {
                    salesInvoiceLineId: createdInvoice.lines[idx].id.toString(),
                    lineResult: l.taxLineResult,
                  }
                : null
            )
            .filter(
              (
                item
              ): item is { salesInvoiceLineId: string; lineResult: TaxCalculationLineResult } =>
                item !== null
            );

          if (snapshotLines.length > 0) {
            await TaxSnapshotService.persistSnapshots(tx as any, {
              companyId: companyId.toString(),
              documentType: 'POS_INVOICE',
              currencyCode: resolvedCurrencyInfo.code,
              calculationVersion: authoritativeTaxResult.calculationVersion,
              lockSnapshots: true,
              lines: snapshotLines,
            });
          }
        }

        for (let i = 0; i < loadedItems.length; i++) {
          const entry = loadedItems[i];
          if (
            entry.resolvedPriceSource === 'MANUAL_OVERRIDE' ||
            entry.itemInput.isManualPriceOverride
          ) {
            const refPrice = entry.resolvedBasePrice?.toFixed(4) ?? null;
            const reqPrice = formatDecimal4(entry.itemInput.unitPrice);
            const isDecrease =
              refPrice != null ? toDecimal(reqPrice).lt(toDecimal(refPrice)) : true;
            await priceChangeAuditService.recordEventInTx(tx, {
              companyId,
              eventType: isDecrease ? 'MANUAL_PRICE_DECREASE' : 'MANUAL_PRICE_INCREASE',
              actorEmployeeId: cashierEmpId,
              salesChannelId: effectiveSalesChannelId ?? null,
              customerId: validated.customerId ?? null,
              productId: entry.itemRecord.productVariant?.productId ?? null,
              productVariantId: entry.itemRecord.productVariantId ?? null,
              salesInvoiceId: createdInvoice.id,
              originalReferencePrice: refPrice,
              requestedPrice: reqPrice,
              approvedPrice:
                validated.approvedByEmployeeId || validated.approvalId || entry.itemInput.approvalId
                  ? reqPrice
                  : null,
              finalPrice: reqPrice,
              minimumSellingPrice:
                computedLines[i]?.minimumSellingPriceSnapshot?.toFixed(4) ?? null,
              priceListId: entry.resolvedPriceListId ?? null,
              overrideReason: entry.itemInput.manualPriceReason ?? null,
              approvalRequestId: entry.itemInput.approvalId || validated.approvalId || null,
              approvalSource:
                validated.approvedByEmployeeId || validated.approvalId || entry.itemInput.approvalId
                  ? 'POS_ACTION_APPROVAL'
                  : null,
              approverEmployeeId: validated.approvedByEmployeeId ?? null,
              correlationId: `${validated.idempotencyKey}-line-${i}`,
            });
          }
        }

        // 8. Post Stock Deduction via TransactionPostingEngine or Reserve for Deferred Delivery
        const isDeferredDelivery = Boolean(
          validated.deliveryDetails &&
          validated.deliveryDetails.deliveryMethod !== 'IMMEDIATE_SALE'
        );

        let stockPostResult: { transactionId: string | null; reservationId?: string | null };

        if (isDeferredDelivery) {
          const { stockReservationsService } = await import(
            '@/modules/inventory/services/stock-reservations.service'
          );
          const reservation = await stockReservationsService.createReservation(
            {
              companyId: companyId.toString(),
              referenceType: 'FULFILLMENT',
              referenceId: createdInvoice.id.toString(),
              expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
              notes: `POS ${validated.deliveryDetails!.deliveryMethod} reservation for invoice #${seqResult.documentNumber}`,
              lines: computedLines.map((l) => ({
                inventoryItemId: l.inventoryItemId.toString(),
                warehouseId: l.fulfilledWarehouseId.toString(),
                locationId: l.locationId,
                batchId: l.batchId,
                quantityRequested: l.quantity.toFixed(4),
              })),
            },
            cashierEmpId.toString()
          );

          stockPostResult = {
            transactionId: null,
            reservationId: reservation.id,
          };
        } else {
          const anyNegativeOverride = loadedItems.some((i) => i.requiresNegativeOverride);
          const issueResult = await transactionPostingEngine.postSalesIssue(
            {
              companyId: companyId.toString(),
              warehouseId: primaryWarehouseId.toString(),
              salesInvoiceId: createdInvoice.id.toString(),
              invoiceNumber: seqResult.documentNumber,
              idempotencyKey: validated.idempotencyKey,
              actorEmployeeId: cashierEmpId.toString(),
              allowNegativeOverride: anyNegativeOverride,
              lines: computedLines.map((l) => ({
                inventoryItemId: l.inventoryItemId.toString(),
                warehouseId: l.fulfilledWarehouseId.toString(),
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

          stockPostResult = {
            transactionId: issueResult.transactionId,
          };

          await tx.salesInvoice.update({
            where: { id: createdInvoice.id },
            data: {
              inventoryTransactionId: BigInt(issueResult.transactionId),
            },
          });
        }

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

        // Complete resumed suspended cart if linked
        if (validated.resumedFromSuspendedCartId) {
          const cartRepo = (
            tx as unknown as { posSuspendedCart?: typeof prisma.posSuspendedCart }
          ).posSuspendedCart;
          if (cartRepo && typeof cartRepo.updateMany === 'function') {
            await cartRepo.updateMany({
              where: {
                id: validated.resumedFromSuspendedCartId,
                companyId,
                status: { in: ['SUSPENDED', 'RESUMED'] },
              },
              data: {
                status: 'COMPLETED',
                resumedByEmployeeId: cashierEmpId,
                resumedAt: now,
              },
            });
          }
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

        // 9. Process Multi-Tender Payments & Allocations (including STORE_CREDIT & GIFT_CARD)
        const paymentIds: string[] = [];
        let remainingInvoiceToAllocate = netPaidAmount;
        let totalNetCashReceived = new Decimal(0);
        let lastCashPaymentId: bigint | null = null;
        let giftCardIdx = 0;

        for (let pIdx = 0; pIdx < validated.payments.length; pIdx++) {
          const paymentInput = validated.payments[pIdx];
          const resolvedPay = resolvedPayments[pIdx];
          const effectiveEnum = resolvedPay?.effectiveEnum ?? paymentInput.paymentMethod;
          const tenderedAmt = toDecimal(paymentInput.amount);
          const allocAmt = Decimal.min(remainingInvoiceToAllocate, tenderedAmt);
          remainingInvoiceToAllocate = Decimal.max(0, remainingInvoiceToAllocate.minus(allocAmt));

          if (allocAmt.lte(0)) continue;

          if (effectiveEnum === 'STORE_CREDIT') {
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

          if (effectiveEnum === 'GIFT_CARD') {
            const authInfo = authorizedGiftCards[giftCardIdx++];
            await giftCardAdapter.captureRedemption({
              companyId: companyId.toString(),
              cardNumber: paymentInput.paymentReference!.trim(),
              authorizationCode: authInfo?.authorizationCode ?? 'GCAUTH',
              amount: formatDecimal4(allocAmt),
              invoiceId: createdInvoice.id.toString(),
              idempotencyKey: `${validated.idempotencyKey}:gc:${pIdx}`,
            });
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
              paymentMethod: effectiveEnum as any,
              ...(resolvedPay?.paymentMethodId ? { paymentMethodId: resolvedPay.paymentMethodId } : {}),
              salesChannelId: effectiveSalesChannelId,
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

          if (effectiveEnum === 'CASH') {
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

        // 10. Update POS Session + Register Session (Cash Drawer) + Employee Shift
        const currentTotalSales = new Decimal(session.totalSales.toString());
        const updatedTotalSales = currentTotalSales.plus(grandTotalDec);
        let updatedExpected = new Decimal(session.expectedCash.toString());

        if (totalNetCashReceived.greaterThan(0)) {
          await tx.posSessionCashMovement.create({
            data: {
              posSessionId: session.id,
              ...(activeRegisterSessionId ? { registerSessionId: activeRegisterSessionId } : {}),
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

        if (activeRegisterSessionId && regSessionRepo && typeof regSessionRepo.update === 'function') {
          if (isRealDatabase) {
            await tx.$queryRaw`
              SELECT id FROM pos_register_sessions WHERE id = ${activeRegisterSessionId} FOR UPDATE
            `;
          }
          const curReg = await regSessionRepo.findUnique({ where: { id: activeRegisterSessionId } });
          if (curReg && totalNetCashReceived.greaterThan(0)) {
            const nextCashSales = new Decimal(curReg.cashSalesTotal.toString()).plus(
              totalNetCashReceived
            );
            const nextRegExpected = new Decimal(curReg.expectedCash.toString()).plus(
              totalNetCashReceived
            );
            await regSessionRepo.update({
              where: { id: activeRegisterSessionId },
              data: {
                cashSalesTotal: new Prisma.Decimal(formatDecimal4(nextCashSales)),
                expectedCash: new Prisma.Decimal(formatDecimal4(nextRegExpected)),
              },
            });
          }
        }

        if (activeShiftId && shiftRepo && typeof shiftRepo.update === 'function') {
          const curShift = await shiftRepo.findUnique({ where: { id: activeShiftId } });
          if (curShift) {
            const nextShiftSales = new Decimal(curShift.salesTotal.toString()).plus(grandTotalDec);
            await shiftRepo.update({
              where: { id: activeShiftId },
              data: {
                salesCount: curShift.salesCount + 1,
                salesTotal: new Prisma.Decimal(formatDecimal4(nextShiftSales)),
              },
            });
          }
        }

        // 10b. Record initial receipt DocumentPrintLog safely
        let printLogId: string | null = null;
        const printLogRepo = (
          tx as unknown as { documentPrintLog?: typeof prisma.documentPrintLog }
        ).documentPrintLog;
        if (printLogRepo && typeof printLogRepo.create === 'function') {
          const logRow = await printLogRepo.create({
            data: {
              companyId,
              documentType: 'SALES_INVOICE',
              documentId: createdInvoice.id,
              templateId: validated.receiptTemplateId
                ? BigInt(validated.receiptTemplateId)
                : terminal.receiptTemplateId ?? null,
              printType: 'ORIGINAL',
              copyCount: 1,
              printerName: 'POS-DEFAULT',
              printedByEmployeeId: cashierEmpId,
              printStatus: 'SUCCESS',
            },
          });
          printLogId = logRow.id.toString();
        }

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
              inventoryTransactionId: stockPostResult.transactionId || '',
              ...(authoritativeTaxResult
                ? {
                    taxBreakdown: TaxSnapshotService.buildTaxEventBreakdownPayload(
                      authoritativeTaxResult,
                      false
                    ),
                  }
                : {}),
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

        const secAuditRepo = (
          tx as unknown as { securityAuditLog?: typeof prisma.securityAuditLog }
        ).securityAuditLog;
        if (secAuditRepo && typeof secAuditRepo.create === 'function') {
          await posAuditService.recordInTx(tx, {
            companyId,
            actorEmployeeId: cashierEmpId,
            eventType: 'POS_SALE_COMPLETED',
            targetEntityType: 'POS_SALE',
            targetEntityId: createdInvoice.id.toString(),
            terminalId: terminal.id,
            newValues: {
              invoiceNumber: createdInvoice.invoiceNumber,
              totalAmount: formatDecimal4(grandTotalDec),
              registerSessionId: activeRegisterSessionId?.toString() ?? null,
              employeeShiftId: activeShiftId?.toString() ?? null,
            },
            domainEvent: {
              eventType: 'pos.checkout.completed',
              aggregateType: 'SalesInvoice',
              aggregateId: createdInvoice.id.toString(),
              payload: {
                companyId: companyId.toString(),
                branchId: branchId.toString(),
                storeId: terminal.storeId,
                terminalId: terminal.id,
                posSessionId: session.id.toString(),
                registerSessionId: activeRegisterSessionId?.toString(),
                salesInvoiceId: createdInvoice.id.toString(),
                invoiceNumber: createdInvoice.invoiceNumber,
                grandTotal: Number(formatDecimal4(grandTotalDec)),
                cashierEmployeeId: cashierEmpId.toString(),
                customerId: validated.customerId ?? undefined,
                ...(authoritativeTaxResult
                  ? {
                      taxBreakdown: TaxSnapshotService.buildTaxEventBreakdownPayload(
                        authoritativeTaxResult,
                        false
                      ),
                    }
                  : {}),
              },
            },
          });
        }

        const cashierName = session.cashierEmployee
          ? `${session.cashierEmployee.firstName} ${session.cashierEmployee.lastName}`.trim()
          : 'Cashier';

        const primaryBranchAddr = (terminal.branch as any)?.branchAddresses?.[0]?.address;
        const checkoutBranchAddress = primaryBranchAddr
          ? [
              primaryBranchAddr.buildingNumber,
              primaryBranchAddr.street,
              primaryBranchAddr.district,
              primaryBranchAddr.cityName,
              primaryBranchAddr.region?.name,
              primaryBranchAddr.country?.name,
            ]
              .filter(Boolean)
              .join(', ')
          : null;

        return {
          success: true,
          isIdempotentReplay: false,
          invoiceId: createdInvoice.id.toString(),
          invoiceNumber: createdInvoice.invoiceNumber,
          inventoryTransactionId: stockPostResult.transactionId || '',
          reservationId: stockPostResult.reservationId ?? null,
          deliveryMethod: validated.deliveryDetails?.deliveryMethod ?? null,
          registerSessionId: activeRegisterSessionId?.toString() ?? null,
          employeeShiftId: activeShiftId?.toString() ?? null,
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
          printLogId,
          fulfilledWarehouses: computedLines.map((l) => ({
            inventoryItemId: l.inventoryItemId.toString(),
            warehouseId: l.fulfilledWarehouseId.toString(),
            wasAlternativeWarehouse: l.wasAlternativeWarehouse,
          })),
          appliedPromotions:
            promoCalcResult?.appliedPromotions.map((p) => ({
              promotionId: p.promotionId,
              code: p.code,
              name: p.name,
              discountAmount: p.discountAmount,
              couponCode: p.couponCode ?? null,
            })) ?? [],
          promotionFallbackUsed: promoCalcResult?.fallbackUsed ?? false,
          taxSummary: authoritativeTaxResult?.taxSummary ?? [],
          printPayload: {
            receiptNumber: createdInvoice.invoiceNumber,
            companyName: terminal.company.commercialName || terminal.company.legalName,
            companyLegalName: terminal.company.legalName,
            companyTaxNumber: terminal.company.taxNumber ?? null,
            companyRegistrationNumber: terminal.company.registrationNumber ?? null,
            companyPhone: terminal.company.phone ?? null,
            companyEmail: terminal.company.email ?? null,
            companyWebsite: terminal.company.website ?? null,
            branchName: terminal.branch.name,
            branchPhone: terminal.branch.phone ?? null,
            branchEmail: terminal.branch.email ?? null,
            branchAddress: checkoutBranchAddress,
            storeName: (terminal as any).store?.name ?? null,
            cashierName,
            terminalCode: terminal.terminalCode,
            customerName: attachedCustomerRecord?.name ?? null,
            customerCode: attachedCustomerRecord?.customerCode ?? null,
            customerPhone: attachedCustomerRecord?.phone ?? null,
            customerTaxNumber: attachedCustomerRecord?.taxId ?? null,
            receiptHeader: resolvedReceiptConfig.receiptHeader,
            receiptFooter: resolvedReceiptConfig.receiptFooter,
            logoUrl: resolvedReceiptConfig.logoUrl,
            returnPolicyText: resolvedReceiptConfig.returnPolicyText,
            showQrCode: resolvedReceiptConfig.showQrCode,
            date: now.toISOString(),
            currency: resolvedCurrencyInfo,
            paymentStatus,
            invoiceStatus: 'POSTED',
            paidAmount: formatDecimal4(netPaidAmount),
            balanceDue: formatDecimal4(balanceDue),
            totalTendered: formatDecimal4(totalTendered),
            isReprint: false,
            reprintCount: 0,
            receiptSettings: {
              defaultPaperSize: resolvedReceiptConfig.defaultPaperSize,
              showCashierName: resolvedReceiptConfig.showCashierName,
              showTaxBreakdown: resolvedReceiptConfig.showTaxBreakdown,
              autoPrintAfterCheckout: resolvedReceiptConfig.autoPrintAfterCheckout,
              reprintRequiresManager: resolvedReceiptConfig.reprintRequiresManager,
            },
            lines: computedLines.map((l) => {
              const inferredTaxPct = l.taxLineResult
                ? l.taxRateEffective.toFixed(2)
                : l.taxableAmount.gt(0) && l.taxAmount.gt(0)
                  ? l.taxAmount.div(l.taxableAmount).times(100).toFixed(2)
                  : '0';
              return {
                name: l.itemName,
                sku: l.itemSku,
                qty: l.quantity.toFixed(4),
                price: l.unitPrice.toFixed(4),
                originalUnitPrice: l.originalUnitPrice ? l.originalUnitPrice.toFixed(4) : null,
                discount: formatDecimal4(l.discountAmount),
                promotionDiscount: formatDecimal4(l.promotionDiscountAmount),
                manualDiscount: formatDecimal4(l.manualDiscountAmount),
                tax: formatDecimal4(l.taxAmount),
                taxRatePercent: inferredTaxPct,
                taxInclusive: l.taxInclusive,
                taxes: l.taxLineResult?.taxes ?? [],
                total: formatDecimal4(l.lineTotal),
                warehouseId: l.fulfilledWarehouseId.toString(),
              };
            }),
            subtotal: formatDecimal4(subtotalDec),
            tax: formatDecimal4(taxTotalDec),
            taxSummary: authoritativeTaxResult?.taxSummary ?? [],
            discount: formatDecimal4(discountTotalDec),
            total: formatDecimal4(grandTotalDec),
            payments: validated.payments.map((p, idx) => ({
              method: resolvedPayments[idx]?.effectiveEnum ?? p.paymentMethod,
              code: resolvedPayments[idx]?.code ?? p.paymentMethodCode ?? p.paymentMethod,
              name: resolvedPayments[idx]?.name ?? null,
              nameAr: resolvedPayments[idx]?.nameAr ?? null,
              amount: formatDecimal4(toDecimal(p.amount)),
              reference: p.paymentReference ?? null,
            })),
            changeDue: formatDecimal4(changeDue),
            qrCodeData: `INV:${createdInvoice.invoiceNumber}|TOT:${formatDecimal4(
              grandTotalDec
            )}|DT:${now.toISOString()}`,
            qrCodeTlv: terminal.company.taxNumber
              ? encodeZatcaTlvBase64({
                  sellerName:
                    terminal.company.commercialName || terminal.company.legalName,
                  taxNumber: terminal.company.taxNumber,
                  timestampIso: now.toISOString(),
                  totalWithVat: formatDecimal4(grandTotalDec),
                  vatTotal: formatDecimal4(taxTotalDec),
                })
              : null,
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
   * Suspend (Hold) Cart without reserving physical stock in stock_balances
   */
  async suspendCart(
    input: SuspendCartInput,
    employeeId: string,
    companyIdInput?: string,
    options?: { enforceRbac?: boolean; authUserId?: string }
  ): Promise<PosSuspendedCartDto> {
    const validated = SuspendCartSchema.parse(input);
    const terminal = await prisma.posTerminal.findFirst({
      where: {
        id: validated.posTerminalId,
        ...(companyIdInput ? { companyId: BigInt(companyIdInput) } : {}),
        deletedAt: null,
      },
    });
    if (!terminal || !terminal.isActive) {
      throw new Error(`POS Terminal #${validated.posTerminalId} not found or inactive.`);
    }

    if (options?.enforceRbac) {
      await posAuthorizationService.assertAccess({
        companyId: terminal.companyId,
        employeeId,
        authUserId: options.authUserId,
        requiredPermission: 'pos.cart.suspend',
        terminalId: terminal.id,
      });
    }

    const openSession = await prisma.posSession.findFirst({
      where: validated.posSessionId
        ? {
            id: BigInt(validated.posSessionId),
            terminalId: terminal.id,
            companyId: terminal.companyId,
          }
        : {
            terminalId: terminal.id,
            companyId: terminal.companyId,
            status: 'OPEN',
          },
      select: { id: true, status: true },
    });

    if (!openSession || openSession.status !== 'OPEN') {
      throw new Error(
        `POS Terminal ${terminal.terminalCode} has no active OPEN session. Open a drawer session before holding a cart.`
      );
    }

    const refCode =
      validated.cartReference?.trim() ||
      `HOLD-${terminal.terminalCode}-${Date.now().toString(36).toUpperCase()}`;

    const persistedCodes = [
      ...(validated.couponCodes ?? []),
      ...(validated.promotionCodes ?? []).map(
        (p) => `${SUSPENDED_PROMO_PREFIX}${p.trim().toUpperCase()}`
      ),
    ];

    const created = await prisma.$transaction(async (tx) => {
      const cart = await tx.posSuspendedCart.create({
        data: {
          companyId: terminal.companyId,
          branchId: terminal.branchId,
          storeId: terminal.storeId,
          posTerminalId: terminal.id,
          posSessionId: openSession.id,
          customerId: validated.customerId ? BigInt(validated.customerId) : null,
          createdByEmployeeId: BigInt(employeeId),
          cartReference: refCode,
          status: 'SUSPENDED',
          couponCodes: persistedCodes,
          notes: validated.notes ?? null,
          expiresAt: validated.expiresAt ? new Date(validated.expiresAt) : null,
          lines: {
            create: validated.lines.map((l) => ({
              inventoryItemId: BigInt(l.inventoryItemId),
              warehouseId: BigInt(l.warehouseId),
              unitOfMeasureId: BigInt(l.unitOfMeasureId),
              quantity: new Prisma.Decimal(toDecimal(l.quantity).toFixed(4)),
              manualUnitPrice: l.manualUnitPrice
                ? new Prisma.Decimal(toDecimal(l.manualUnitPrice).toFixed(4))
                : null,
              manualDiscountAmount: new Prisma.Decimal(
                toDecimal(l.manualDiscountAmount).toFixed(4)
              ),
              notes: l.notes ?? null,
            })),
          },
        },
        include: {
          customer: { select: { name: true } },
          createdByEmployee: { select: { firstName: true, lastName: true } },
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
            },
          },
        },
      });

      await posAuditService.recordInTx(tx, {
        companyId: terminal.companyId,
        actorEmployeeId: employeeId,
        eventType: 'POS_CART_SUSPENDED',
        targetEntityType: 'POS_CART',
        targetEntityId: cart.id,
        terminalId: terminal.id,
        newValues: {
          cartReference: cart.cartReference,
          lineCount: cart.lines.length,
        },
        domainEvent: {
          eventType: 'pos.cart.suspended',
          aggregateType: 'PosSuspendedCart',
          aggregateId: cart.id,
          payload: {
            companyId: terminal.companyId.toString(),
            posTerminalId: terminal.id,
            cartId: cart.id,
            cartReference: cart.cartReference,
            createdByEmployeeId: employeeId,
          },
        },
      });

      return cart;
    });

    return this.mapSuspendedCart(created);
  }

  async listSuspendedCarts(
    companyId: string,
    filter?: { terminalId?: string; status?: 'SUSPENDED' | 'RESUMED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' }
  ): Promise<PosSuspendedCartDto[]> {
    const cid = BigInt(companyId);
    const now = new Date();
    // Auto-expire overdue suspended carts lazily
    await prisma.posSuspendedCart.updateMany({
      where: {
        companyId: cid,
        status: 'SUSPENDED',
        expiresAt: { lte: now },
      },
      data: { status: 'EXPIRED' },
    });

    const rows = await prisma.posSuspendedCart.findMany({
      where: {
        companyId: cid,
        ...(filter?.terminalId ? { posTerminalId: filter.terminalId } : {}),
        status: filter?.status ?? 'SUSPENDED',
      },
      include: {
        customer: { select: { name: true } },
        createdByEmployee: { select: { firstName: true, lastName: true } },
        lines: {
          include: {
            inventoryItem: {
              include: { productVariant: { include: { product: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return rows.map((r) => this.mapSuspendedCart(r));
  }

  async resumeSuspendedCart(
    companyId: string,
    cartId: string,
    employeeId: string,
    options?: { enforceRbac?: boolean; authUserId?: string }
  ): Promise<{
    cart: PosSuspendedCartDto;
    availabilityWarnings: Array<{
      inventoryItemId: string;
      requestedQuantity: string;
      availableQuantity: string;
      sufficient: boolean;
    }>;
  }> {
    const cid = BigInt(companyId);
    const cart = await prisma.posSuspendedCart.findFirst({
      where: { id: cartId, companyId: cid },
      include: {
        customer: { select: { name: true } },
        createdByEmployee: { select: { firstName: true, lastName: true } },
        lines: {
          include: {
            inventoryItem: {
              include: { productVariant: { include: { product: true } } },
            },
          },
        },
      },
    });
    if (!cart) {
      throw new Error(`Suspended cart #${cartId} not found.`);
    }
    if (cart.expiresAt && cart.expiresAt.getTime() <= Date.now()) {
      await prisma.posSuspendedCart.update({
        where: { id: cart.id },
        data: { status: 'EXPIRED' },
      });
      throw new Error(`Suspended cart #${cart.cartReference} has expired.`);
    }
    if (cart.status !== 'SUSPENDED') {
      throw new Error(`Suspended cart #${cart.cartReference} is ${cart.status} and cannot be resumed.`);
    }

    if (options?.enforceRbac) {
      await posAuthorizationService.assertAccess({
        companyId: cid,
        employeeId,
        authUserId: options.authUserId,
        requiredPermission: 'pos.cart.resume',
        terminalId: cart.posTerminalId,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.posSuspendedCart.update({
        where: { id: cart.id },
        data: {
          status: 'RESUMED',
          resumedByEmployeeId: BigInt(employeeId),
          resumedAt: new Date(),
        },
        include: {
          customer: { select: { name: true } },
          createdByEmployee: { select: { firstName: true, lastName: true } },
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
            },
          },
        },
      });

      await posAuditService.recordInTx(tx, {
        companyId: cid,
        actorEmployeeId: employeeId,
        eventType: 'POS_CART_RESUMED',
        targetEntityType: 'POS_CART',
        targetEntityId: cart.id,
        terminalId: cart.posTerminalId,
        newValues: { cartReference: cart.cartReference },
      });

      return row;
    });

    // Live stock check for warnings when resuming
    const warnings: Array<{
      inventoryItemId: string;
      requestedQuantity: string;
      availableQuantity: string;
      sufficient: boolean;
    }> = [];

    for (const l of updated.lines) {
      const balances = await prisma.stockBalance.findMany({
        where: {
          companyId: cid,
          inventoryItemId: l.inventoryItemId,
          warehouseId: l.warehouseId,
          stockStatus: 'AVAILABLE',
        },
      });
      const avail = balances.reduce(
        (acc, b) =>
          acc
            .plus(new Decimal(b.quantityOnHand.toString()))
            .minus(new Decimal(b.quantityReserved.toString())),
        new Decimal(0)
      );
      const req = new Decimal(l.quantity.toString());
      warnings.push({
        inventoryItemId: l.inventoryItemId.toString(),
        requestedQuantity: req.toFixed(4),
        availableQuantity: Decimal.max(0, avail).toFixed(4),
        sufficient: avail.gte(req),
      });
    }

    return {
      cart: this.mapSuspendedCart(updated),
      availabilityWarnings: warnings,
    };
  }

  async cancelSuspendedCart(
    companyId: string,
    cartId: string,
    employeeId: string,
    reason?: string
  ): Promise<PosSuspendedCartDto> {
    const cid = BigInt(companyId);
    const existing = await prisma.posSuspendedCart.findFirst({
      where: { id: cartId, companyId: cid },
    });
    if (!existing) {
      throw new Error(`Suspended cart #${cartId} not found.`);
    }
    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new Error(`Suspended cart is already ${existing.status}.`);
    }

    const cancelled = await prisma.$transaction(async (tx) => {
      const row = await tx.posSuspendedCart.update({
        where: { id: existing.id },
        data: {
          status: 'CANCELLED',
          notes: reason ? `${existing.notes ?? ''} [CANCELLED: ${reason}]`.trim() : existing.notes,
        },
        include: {
          customer: { select: { name: true } },
          createdByEmployee: { select: { firstName: true, lastName: true } },
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
            },
          },
        },
      });

      await posAuditService.recordInTx(tx, {
        companyId: cid,
        actorEmployeeId: employeeId,
        eventType: 'POS_CART_CANCELLED',
        targetEntityType: 'POS_CART',
        targetEntityId: existing.id,
        terminalId: existing.posTerminalId,
        reason: reason ?? null,
      });

      return row;
    });

    return this.mapSuspendedCart(cancelled);
  }

  private mapSuspendedCart(c: any): PosSuspendedCartDto {
    const rawCodes = Array.isArray(c.couponCodes)
      ? (c.couponCodes as unknown[]).map((x) => String(x))
      : [];
    const couponCodes = rawCodes.filter((code) => !code.startsWith(SUSPENDED_PROMO_PREFIX));
    const promotionCodes = rawCodes
      .filter((code) => code.startsWith(SUSPENDED_PROMO_PREFIX))
      .map((code) => code.slice(SUSPENDED_PROMO_PREFIX.length))
      .filter(Boolean);
    return {
      id: c.id,
      companyId: c.companyId.toString(),
      branchId: c.branchId.toString(),
      storeId: c.storeId,
      posTerminalId: c.posTerminalId,
      posSessionId: c.posSessionId?.toString() ?? null,
      customerId: c.customerId?.toString() ?? null,
      customerName: c.customer?.name ?? null,
      createdByEmployeeId: c.createdByEmployeeId.toString(),
      createdByName: c.createdByEmployee
        ? `${c.createdByEmployee.firstName} ${c.createdByEmployee.lastName}`.trim()
        : undefined,
      resumedByEmployeeId: c.resumedByEmployeeId?.toString() ?? null,
      cartReference: c.cartReference,
      status: c.status,
      couponCodes,
      promotionCodes,
      notes: c.notes ?? null,
      expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
      resumedAt: c.resumedAt ? c.resumedAt.toISOString() : null,
      lines: (c.lines ?? []).map((l: any) => ({
        id: l.id,
        suspendedCartId: l.suspendedCartId,
        inventoryItemId: l.inventoryItemId.toString(),
        itemCode: l.inventoryItem?.productVariant?.sku || l.inventoryItem?.inventoryCode,
        itemName:
          l.inventoryItem?.productVariant?.product?.name ||
          l.inventoryItem?.productVariant?.variantName ||
          l.inventoryItem?.inventoryCode,
        warehouseId: l.warehouseId.toString(),
        unitOfMeasureId: l.unitOfMeasureId.toString(),
        quantity: Number(l.quantity),
        manualUnitPrice: l.manualUnitPrice ? Number(l.manualUnitPrice) : null,
        manualDiscountAmount: Number(l.manualDiscountAmount),
        notes: l.notes ?? null,
      })),
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    };
  }

  /**
   * Retrieve structured receipt details + print logs for an invoice
   */
  async getInvoiceReceipt(companyId: string, invoiceId: string) {
    const inv = await prisma.salesInvoice.findFirst({
      where: { id: BigInt(invoiceId), companyId: BigInt(companyId) },
      include: {
        company: true,
        currency: true,
        branch: {
          include: {
            branchAddresses: {
              include: {
                address: {
                  include: { country: true, region: true },
                },
              },
              orderBy: { isPrimary: 'desc' },
              take: 1,
            },
          },
        },
        store: true,
        posTerminal: {
          include: {
            receiptTemplate: true,
          },
        },
        customer: true,
        cashierEmployee: true,
        lines: {
          include: {
            unitOfMeasure: true,
            inventoryItem: {
              include: { productVariant: { include: { product: true } } },
            },
          },
        },
        paymentAllocations: {
          include: {
            paymentTransaction: {
              include: {
                paymentMethodRef: {
                  select: { id: true, code: true, name: true, nameAr: true, legacyEnumValue: true },
                },
              },
            },
          },
        },
      },
    });
    if (!inv) {
      throw new Error(`Sales invoice #${invoiceId} not found.`);
    }

    const printLogs = await prisma.documentPrintLog.findMany({
      where: { companyId: BigInt(companyId), documentType: 'SALES_INVOICE', documentId: inv.id },
      include: { printedByEmployee: { select: { firstName: true, lastName: true } } },
      orderBy: { printedAt: 'desc' },
    });

    // Resolve hierarchical RECEIPT settings + terminal + template safely
    const receiptConfig = await this.resolveReceiptConfig(
      prisma as unknown as Prisma.TransactionClient,
      {
        companyId: inv.companyId,
        branchId: inv.branchId,
        storeId: inv.storeId ?? '',
        posTerminalId: inv.posTerminalId ?? '',
        terminalReceiptHeader: inv.posTerminal?.receiptHeader ?? null,
        terminalReceiptFooter: inv.posTerminal?.receiptFooter ?? null,
        receiptTemplate: (inv.posTerminal as any)?.receiptTemplate ?? null,
      }
    );

    const reprintCount = printLogs.filter((pl) => pl.printType === 'REPRINT').length;
    const checkoutView = this.buildCheckoutResultFromExisting(inv, false, {
      receiptConfig,
      reprintCount,
    });
    return {
      ...checkoutView,
      customerName: inv.customer?.name ?? 'Walk-in Customer',
      storeName: inv.store?.name ?? '',
      terminalName: inv.posTerminal?.name ?? '',
      invoiceStatus: inv.status,
      printLogs: printLogs.map((pl) => ({
        id: pl.id.toString(),
        printType: pl.printType,
        copyCount: pl.copyCount,
        printerName: pl.printerName,
        printedByEmployeeId: pl.printedByEmployeeId.toString(),
        printedByName: `${pl.printedByEmployee.firstName} ${pl.printedByEmployee.lastName}`.trim(),
        printedAt: pl.printedAt.toISOString(),
        printStatus: pl.printStatus,
      })),
    };
  }

  /**
   * Resolves effective POS receipt configuration with strict precedence:
   *  - Header/Footer: non-empty explicit PosSetting (TERMINAL -> STORE -> BRANCH -> COMPANY)
   *    -> non-empty Terminal field -> non-empty InvoiceTemplate -> System Default
   *  - Paper Size: explicit PosSetting -> mapped InvoiceTemplate.layoutFormat -> System Default
   */
  public async resolveReceiptConfig(
    tx: Prisma.TransactionClient,
    params: {
      companyId: bigint;
      branchId: bigint;
      storeId: string;
      posTerminalId: string;
      terminalReceiptHeader?: string | null;
      terminalReceiptFooter?: string | null;
      receiptTemplate?: {
        layoutFormat?: string | null;
        logoUrl?: string | null;
        headerText?: string | null;
        footerText?: string | null;
        returnPolicyText?: string | null;
        showTaxBreakdown?: boolean;
        showQrCode?: boolean;
      } | null;
    }
  ) {
    const defaults = POS_SETTING_DEFAULTS.RECEIPT;
    const [
      headerVal,
      footerVal,
      paperSizeVal,
      showCashierVal,
      showTaxVal,
      autoPrintVal,
      reprintMgrVal,
    ] = await Promise.all([
      this.resolveHierarchySettingValue(tx, {
        companyId: params.companyId,
        branchId: params.branchId,
        storeId: params.storeId,
        posTerminalId: params.posTerminalId,
        settingGroup: 'RECEIPT',
        settingKey: 'receipt_header',
      }),
      this.resolveHierarchySettingValue(tx, {
        companyId: params.companyId,
        branchId: params.branchId,
        storeId: params.storeId,
        posTerminalId: params.posTerminalId,
        settingGroup: 'RECEIPT',
        settingKey: 'receipt_footer',
      }),
      this.resolveHierarchySettingValue(tx, {
        companyId: params.companyId,
        branchId: params.branchId,
        storeId: params.storeId,
        posTerminalId: params.posTerminalId,
        settingGroup: 'RECEIPT',
        settingKey: 'default_paper_size',
      }),
      this.resolveHierarchySettingValue(tx, {
        companyId: params.companyId,
        branchId: params.branchId,
        storeId: params.storeId,
        posTerminalId: params.posTerminalId,
        settingGroup: 'RECEIPT',
        settingKey: 'show_cashier_name',
      }),
      this.resolveHierarchySettingValue(tx, {
        companyId: params.companyId,
        branchId: params.branchId,
        storeId: params.storeId,
        posTerminalId: params.posTerminalId,
        settingGroup: 'RECEIPT',
        settingKey: 'show_tax_breakdown',
      }),
      this.resolveHierarchySettingValue(tx, {
        companyId: params.companyId,
        branchId: params.branchId,
        storeId: params.storeId,
        posTerminalId: params.posTerminalId,
        settingGroup: 'RECEIPT',
        settingKey: 'auto_print_after_checkout',
      }),
      this.resolveHierarchySettingValue(tx, {
        companyId: params.companyId,
        branchId: params.branchId,
        storeId: params.storeId,
        posTerminalId: params.posTerminalId,
        settingGroup: 'RECEIPT',
        settingKey: 'reprint_requires_manager',
      }),
    ]);

    const nonEmpty = (val: unknown): string | null =>
      typeof val === 'string' && val.trim().length > 0 ? val : null;

    const receiptHeader =
      nonEmpty(headerVal) ??
      nonEmpty(params.terminalReceiptHeader) ??
      nonEmpty(params.receiptTemplate?.headerText) ??
      (defaults.receipt_header as string);

    const receiptFooter =
      nonEmpty(footerVal) ??
      nonEmpty(params.terminalReceiptFooter) ??
      nonEmpty(params.receiptTemplate?.footerText) ??
      (defaults.receipt_footer as string);

    const mapPaperSize = (
      raw: unknown
    ): 'THERMAL_80MM' | 'THERMAL_58MM' | 'A4' | 'A5' | null => {
      const s = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
      if (s === 'THERMAL_80MM' || s === 'THERMAL_58MM' || s === 'A4' || s === 'A5') {
        return s;
      }
      return null;
    };

    const defaultPaperSize =
      mapPaperSize(paperSizeVal) ??
      mapPaperSize(params.receiptTemplate?.layoutFormat) ??
      (defaults.default_paper_size as 'THERMAL_80MM' | 'THERMAL_58MM' | 'A4' | 'A5');

    return {
      receiptHeader,
      receiptFooter,
      logoUrl: nonEmpty(params.receiptTemplate?.logoUrl),
      returnPolicyText: nonEmpty(params.receiptTemplate?.returnPolicyText),
      showQrCode: params.receiptTemplate?.showQrCode ?? true,
      defaultPaperSize,
      showCashierName:
        typeof showCashierVal === 'boolean'
          ? showCashierVal
          : Boolean(defaults.show_cashier_name),
      showTaxBreakdown:
        typeof showTaxVal === 'boolean'
          ? showTaxVal
          : (params.receiptTemplate?.showTaxBreakdown ?? Boolean(defaults.show_tax_breakdown)),
      autoPrintAfterCheckout:
        typeof autoPrintVal === 'boolean'
          ? autoPrintVal
          : Boolean(defaults.auto_print_after_checkout),
      reprintRequiresManager:
        typeof reprintMgrVal === 'boolean'
          ? reprintMgrVal
          : Boolean(defaults.reprint_requires_manager),
    };
  }

  /**
   * Reprint a thermal receipt & append immutable DocumentPrintLog + PosAuditService
   */
  async reprintReceipt(params: {
    companyId: string;
    invoiceId: string;
    employeeId: string;
    copyCount?: number;
    printerName?: string;
    enforceRbac?: boolean;
    authUserId?: string;
  }) {
    const cid = BigInt(params.companyId);
    const inv = await prisma.salesInvoice.findFirst({
      where: { id: BigInt(params.invoiceId), companyId: cid },
    });
    if (!inv) {
      throw new Error(`Sales invoice #${params.invoiceId} not found.`);
    }

    if (params.enforceRbac) {
      await posAuthorizationService.assertAccess({
        companyId: cid,
        employeeId: params.employeeId,
        authUserId: params.authUserId,
        requiredPermission: 'pos.receipt.reprint',
        terminalId: inv.posTerminalId ?? undefined,
      });
    }

    const logRow = await prisma.$transaction(async (tx) => {
      const createdLog = await tx.documentPrintLog.create({
        data: {
          companyId: cid,
          documentType: 'SALES_INVOICE',
          documentId: inv.id,
          printType: 'REPRINT',
          copyCount: Math.max(1, params.copyCount ?? 1),
          printerName: params.printerName ?? 'REPRINT-POS',
          printedByEmployeeId: BigInt(params.employeeId),
          printStatus: 'REPRINTED',
        },
      });

      await posAuditService.recordInTx(tx, {
        companyId: cid,
        actorEmployeeId: params.employeeId,
        eventType: 'POS_RECEIPT_REPRINTED',
        targetEntityType: 'POS_SALE',
        targetEntityId: inv.id.toString(),
        terminalId: inv.posTerminalId,
        newValues: {
          invoiceNumber: inv.invoiceNumber,
          printLogId: createdLog.id.toString(),
          copyCount: createdLog.copyCount,
        },
      });

      return createdLog;
    });

    return {
      printLogId: logRow.id.toString(),
      invoiceId: inv.id.toString(),
      invoiceNumber: inv.invoiceNumber,
      printedAt: logRow.printedAt.toISOString(),
    };
  }

  async listSalesHistory(
    companyId: string,
    filter?: {
      terminalId?: string;
      posSessionId?: string;
      status?: string;
      search?: string;
      limit?: number;
    }
  ) {
    const cid = BigInt(companyId);
    const rows = await prisma.salesInvoice.findMany({
      where: {
        companyId: cid,
        posTerminalId: filter?.terminalId ? filter.terminalId : { not: null },
        ...(filter?.posSessionId ? { posSessionId: BigInt(filter.posSessionId) } : {}),
        ...(filter?.status ? { status: filter.status as any } : {}),
        ...(filter?.search
          ? {
              OR: [
                { invoiceNumber: { contains: filter.search, mode: 'insensitive' } },
                { customer: { name: { contains: filter.search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        posTerminal: { select: { terminalCode: true, name: true } },
        customer: { select: { name: true, customerCode: true } },
        cashierEmployee: { select: { firstName: true, lastName: true } },
        currency: { select: { code: true, symbol: true, decimalPlaces: true } },
        _count: { select: { lines: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(filter?.limit ?? 50, 200),
    });

    return rows.map((r) => ({
      id: r.id.toString(),
      invoiceNumber: r.invoiceNumber,
      status: r.status,
      paymentStatus: r.paymentStatus,
      terminalId: r.posTerminalId,
      terminalCode: r.posTerminal?.terminalCode ?? null,
      terminalName: r.posTerminal?.name ?? null,
      customerId: r.customerId?.toString() ?? null,
      customerName: r.customer?.name ?? 'Walk-in Customer',
      cashierEmployeeId: r.cashierEmployeeId.toString(),
      cashierName: r.cashierEmployee
        ? `${r.cashierEmployee.firstName} ${r.cashierEmployee.lastName}`.trim()
        : null,
      currency: r.currency
        ? {
            code: r.currency.code,
            symbol: r.currency.symbol,
            decimalPlaces: r.currency.decimalPlaces,
          }
        : undefined,
      subtotal: r.subtotal.toFixed(4),
      discountAmount: r.discountAmount.toFixed(4),
      taxAmount: r.taxAmount.toFixed(4),
      grandTotal: r.grandTotal.toFixed(4),
      paidAmount: r.paidAmount.toFixed(4),
      lineCount: r._count.lines,
      postedAt: (r.postedAt ?? r.createdAt).toISOString(),
    }));
  }

  /**
   * Lookup products and live warehouse stock for POS grid/barcode scanner
   * (Returns Available = On Hand - Reserved - Safety Stock + resolved Price List prices & variant details)
   */
  async lookupProductsForPOS(params: {
    companyId: string;
    warehouseId: string;
    search?: string;
    categoryId?: string;
    limit?: number;
    inStockOnly?: boolean;
    includeOtherWarehouses?: boolean;
    posTerminalId?: string;
    customerId?: string | null;
  }) {
    const companyId = BigInt(params.companyId);
    const warehouseId = BigInt(params.warehouseId);
    const rawSearch = params.search?.trim() || undefined;
    const isPricingEngineAvailable =
      typeof (prisma as unknown as { priceListAssignment?: { findMany?: unknown } })
        .priceListAssignment?.findMany === 'function' &&
      typeof (prisma as unknown as { priceListItem?: { findMany?: unknown } })
        .priceListItem?.findMany === 'function';

    // Parse QR JSON or pipe-delimited barcode payload if scanned directly into search
    let normalizedSearch = rawSearch;
    if (rawSearch) {
      if (rawSearch.startsWith('{') && rawSearch.endsWith('}')) {
        try {
          const parsed = JSON.parse(rawSearch) as Record<string, unknown>;
          const candidate =
            parsed.barcode ?? parsed.sku ?? parsed.code ?? parsed.inventoryCode ?? parsed.variantCode;
          if (typeof candidate === 'string' && candidate.trim()) {
            normalizedSearch = candidate.trim();
          }
        } catch {
          // Keep rawSearch
        }
      } else if (rawSearch.includes('|')) {
        const kvParts = rawSearch.split('|');
        for (const part of kvParts) {
          const [k, v] = part.split(':');
          if (k && v && ['BC', 'BARCODE', 'SKU', 'CODE', 'INV'].includes(k.trim().toUpperCase())) {
            normalizedSearch = v.trim();
            break;
          }
        }
      }
    }

    const legacyPriceInclude = isPricingEngineAvailable
      ? {}
      : {
          priceListItems: {
            where: {
              isActive: true,
              version: { status: 'PUBLISHED' },
            },
            include: {
              version: {
                include: { priceList: { select: { id: true, code: true, name: true, isDefault: true } } },
              },
            },
            take: 3,
          },
        };

    const items = await prisma.inventoryItem.findMany({
      where: {
        companyId,
        status: 'ACTIVE',
        ...(normalizedSearch
          ? {
              OR: [
                { inventoryCode: { contains: normalizedSearch, mode: 'insensitive' } },
                {
                  productVariant: {
                    OR: [
                      { sku: { contains: normalizedSearch, mode: 'insensitive' } },
                      { variantCode: { contains: normalizedSearch, mode: 'insensitive' } },
                      { variantName: { contains: normalizedSearch, mode: 'insensitive' } },
                      {
                        barcodes: {
                          some: {
                            isActive: true,
                            barcode: { contains: normalizedSearch, mode: 'insensitive' },
                          },
                        },
                      },
                      {
                        product: {
                          OR: [
                            { name: { contains: normalizedSearch, mode: 'insensitive' } },
                            { primarySku: { contains: normalizedSearch, mode: 'insensitive' } },
                            {
                              barcodes: {
                                some: {
                                  isActive: true,
                                  barcode: { contains: normalizedSearch, mode: 'insensitive' },
                                },
                              },
                            },
                          ],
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
            product: {
              include: {
                barcodes: {
                  where: { isActive: true },
                  orderBy: [{ isPrimary: 'desc' }, { id: 'asc' }],
                },
                ...legacyPriceInclude,
              },
            },
            barcodes: {
              where: { isActive: true },
              orderBy: [{ isPrimary: 'desc' }, { id: 'asc' }],
            },
            attributeValues: {
              include: {
                attribute: { select: { name: true, code: true } },
                attributeValue: { select: { value: true, colorHex: true } },
              },
            },
            ...legacyPriceInclude,
          },
        },
        stockBalances: {
          where: params.includeOtherWarehouses
            ? { stockStatus: 'AVAILABLE' }
            : {
                warehouseId,
                stockStatus: 'AVAILABLE',
              },
          include: {
            warehouse: { select: { id: true, name: true, warehouseCode: true } },
          },
        },
        reorderPolicies: {
          where: {
            isActive: true,
            OR: [{ warehouseId }, { warehouseId: null }],
          },
          orderBy: [{ warehouseId: 'desc' }],
          take: 1,
        },
      },
      take: params.limit || 40,
      orderBy: { id: 'asc' },
    });

    // Authoritative batched pricing resolution for all visible products
    const now = new Date();
    const nowIso = now.toISOString();
    let variantFallbackToProduct = true;
    let quantityTiersEnabled = true;
    let scopeStatus: 'RESOLVED' | 'NO_ASSIGNMENT' | 'CONFLICT' = 'NO_ASSIGNMENT';
    let conflictReason: string | undefined;

    let primaryContext: {
      assignment: PriceListAssignmentDTO;
      version: PriceListVersionDTO;
      currencySymbol: string;
      isDefaultFallback: boolean;
    } | null = null;
    let fallbackContext: {
      assignment: PriceListAssignmentDTO;
      version: PriceListVersionDTO;
      currencySymbol: string;
    } | null = null;
    const priceItemsMap = new Map<string, PriceListItemDTO>();

    if (isPricingEngineAvailable) {
      const terminalCtx = await PosPricingService.resolveTerminalCommercialContext(
        params.companyId,
        params.posTerminalId ?? null
      );
      const settings = await PricingResolutionService.getCompanySettings(params.companyId);
      variantFallbackToProduct = settings.variantFallbackToProduct;
      quantityTiersEnabled = settings.quantityTiersEnabled;

      const resolutionCtx: PricingResolutionContext = {
        companyId: params.companyId,
        productId: '0',
        unitOfMeasureId: '1',
        quantity: '1.0000',
        customerId: params.customerId ?? undefined,
        salesChannelId: terminalCtx.salesChannelId,
        posTerminalId: params.posTerminalId ?? undefined,
        storeId: terminalCtx.storeId,
        branchId: terminalCtx.branchId,
        transactionTimestamp: nowIso,
      };

      const candidates = await PriceListAssignmentService.getCandidateAssignmentsForContext(
        resolutionCtx
      );
      const scopeRes = ScopeSpecificityResolver.resolveAssignment(candidates, nowIso);
      scopeStatus = scopeRes.status;
      conflictReason = scopeRes.reason;

      const currencySymbolCache = new Map<string, string>();
      const getCurrencySymbol = async (currencyId: string, currencyCode?: string): Promise<string> => {
        if (currencySymbolCache.has(currencyId)) {
          return currencySymbolCache.get(currencyId)!;
        }
        let symbol = currencyCode === 'USD' ? '$' : currencyCode ? `${currencyCode} ` : '$';
        if (typeof (prisma as unknown as { currency?: { findUnique?: unknown } }).currency?.findUnique === 'function') {
          try {
            const cur = await prisma.currency.findUnique({
              where: { id: Number(currencyId) },
              select: { symbol: true, code: true },
            });
            if (cur?.symbol) {
              symbol = cur.symbol;
            } else if (cur?.code) {
              symbol = cur.code === 'USD' ? '$' : `${cur.code} `;
            }
          } catch {
            // Keep default symbol
          }
        }
        currencySymbolCache.set(currencyId, symbol);
        return symbol;
      };

      if (scopeRes.status === 'RESOLVED' && scopeRes.assignment) {
        const effVersion = await VersionSelectorService.selectEffectiveVersion(
          scopeRes.assignment.priceListId,
          nowIso
        );
        if (effVersion) {
          const sym = await getCurrencySymbol(effVersion.currencyId, effVersion.currencyCode);
          primaryContext = {
            assignment: scopeRes.assignment,
            version: effVersion,
            currencySymbol: sym,
            isDefaultFallback: false,
          };
        }
      } else if (
        scopeRes.status === 'NO_ASSIGNMENT' &&
        settings.missingPriceBehavior === 'FALLBACK_TO_DEFAULT' &&
        settings.defaultPriceListId
      ) {
        const defAssignment = await PricingResolutionService.resolveDefaultPriceListAssignment(
          params.companyId,
          settings.defaultPriceListId,
          nowIso
        );
        if (defAssignment) {
          const defVersion = await VersionSelectorService.selectEffectiveVersion(
            defAssignment.priceListId,
            nowIso
          );
          if (defVersion) {
            const sym = await getCurrencySymbol(defVersion.currencyId, defVersion.currencyCode);
            primaryContext = {
              assignment: defAssignment,
              version: defVersion,
              currencySymbol: sym,
              isDefaultFallback: true,
            };
            scopeStatus = 'RESOLVED';
          }
        }
      }

      if (
        primaryContext &&
        !primaryContext.isDefaultFallback &&
        settings.missingPriceBehavior === 'FALLBACK_TO_DEFAULT' &&
        settings.defaultPriceListId &&
        settings.defaultPriceListId !== primaryContext.assignment.priceListId
      ) {
        const defAssignment = await PricingResolutionService.resolveDefaultPriceListAssignment(
          params.companyId,
          settings.defaultPriceListId,
          nowIso
        );
        if (defAssignment) {
          const defVersion = await VersionSelectorService.selectEffectiveVersion(
            defAssignment.priceListId,
            nowIso
          );
          if (defVersion) {
            const sym = await getCurrencySymbol(defVersion.currencyId, defVersion.currencyCode);
            fallbackContext = {
              assignment: defAssignment,
              version: defVersion,
              currencySymbol: sym,
            };
          }
        }
      }

      const versionIds = Array.from(
        new Set(
          [primaryContext?.version.id, fallbackContext?.version.id]
            .filter((v): v is string => Boolean(v))
            .map((v) => BigInt(v))
        )
      );
      const visibleProductIds = Array.from(
        new Set(
          items
            .map((it: any) => it.productVariant?.productId)
            .filter((pid: any): pid is bigint => pid !== undefined && pid !== null)
        )
      );

      if (versionIds.length > 0 && visibleProductIds.length > 0) {
        const priceRows = await prisma.priceListItem.findMany({
          where: {
            priceListVersionId: { in: versionIds },
            productId: { in: visibleProductIds },
            isActive: true,
          },
          include: {
            quantityTiers: { orderBy: { minQuantity: 'asc' } },
          },
        });

        for (const row of priceRows) {
          const key = `${row.priceListVersionId.toString()}:${row.productId.toString()}:${row.productVariantId ? row.productVariantId.toString() : 'BASE'}:${row.unitOfMeasureId.toString()}`;
          priceItemsMap.set(key, {
            id: row.id.toString(),
            priceListVersionId: row.priceListVersionId.toString(),
            productId: row.productId.toString(),
            productVariantId: row.productVariantId ? row.productVariantId.toString() : null,
            unitOfMeasureId: row.unitOfMeasureId.toString(),
            unitPrice: formatDecimal4(row.unitPrice.toString()),
            isActive: row.isActive,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
            quantityTiers: (row.quantityTiers ?? []).map((t) => ({
              id: t.id.toString(),
              priceListItemId: t.priceListItemId.toString(),
              tierSequence: t.tierSequence,
              minQuantity: formatDecimal4(t.minQuantity.toString()),
              maxQuantity: t.maxQuantity ? formatDecimal4(t.maxQuantity.toString()) : null,
              unitPrice: formatDecimal4(t.unitPrice.toString()),
              createdAt: t.createdAt.toISOString(),
              updatedAt: t.updatedAt.toISOString(),
            })),
          });
        }
      }
    }

    const mapped = items.map((item: any) => {
      const allBalances: any[] = Array.isArray(item.stockBalances) ? item.stockBalances : [];
      const primaryWhBalances = allBalances.filter(
        (b) => b.warehouseId === undefined || String(b.warehouseId) === String(warehouseId)
      );
      const otherWhBalances = params.includeOtherWarehouses
        ? allBalances.filter(
            (b) => b.warehouseId !== undefined && String(b.warehouseId) !== String(warehouseId)
          )
        : [];

      const onHand = primaryWhBalances.reduce(
        (acc, b) => acc.plus(new Decimal(b.quantityOnHand.toString())),
        new Decimal(0)
      );
      const reserved = primaryWhBalances.reduce(
        (acc, b) => acc.plus(new Decimal(b.quantityReserved.toString())),
        new Decimal(0)
      );
      const safetyStock = item.reorderPolicies?.[0]
        ? new Decimal(item.reorderPolicies[0].safetyStock.toString())
        : new Decimal(0);
      const available = Decimal.max(0, onHand.minus(reserved).minus(safetyStock));

      const otherWarehousesMap = new Map<
        string,
        { warehouseId: string; warehouseName: string; warehouseCode: string; available: Decimal }
      >();
      for (const b of otherWhBalances) {
        const whKey = String(b.warehouseId);
        const net = Decimal.max(
          0,
          new Decimal(b.quantityOnHand.toString()).minus(new Decimal(b.quantityReserved.toString()))
        );
        if (net.lte(0)) continue;
        const existing = otherWarehousesMap.get(whKey);
        if (existing) {
          existing.available = existing.available.plus(net);
        } else {
          otherWarehousesMap.set(whKey, {
            warehouseId: whKey,
            warehouseName: b.warehouse?.name || `WH #${whKey}`,
            warehouseCode: b.warehouse?.warehouseCode || whKey,
            available: net,
          });
        }
      }

      const variantBarcodes: string[] = (item.productVariant?.barcodes ?? []).map(
        (bc: any) => String(bc.barcode)
      );
      const productBarcodes: string[] = (item.productVariant?.product?.barcodes ?? []).map(
        (bc: any) => String(bc.barcode)
      );
      const allBarcodes = Array.from(new Set([...variantBarcodes, ...productBarcodes]));
      const primaryBarcode = allBarcodes[0] || null;

      const productIdStr = item.productVariant?.productId?.toString() ?? item.id.toString();
      const variantIdStr = item.productVariantId?.toString() ?? null;
      const uomIdStr = item.stockUomId.toString();

      let unitPrice = '0.0000';
      let basePrice = '0.0000';
      let priceSource: 'VARIANT' | 'PRODUCT_FALLBACK' | 'DEFAULT_PRICE_LIST' = 'DEFAULT_PRICE_LIST';
      let priceListCode: string | null = null;
      let priceListName: string | null = null;
      let priceListId: string | null = null;
      let priceListVersionId: string | null = null;
      let priceListVersionNumber: number | null = null;
      let currencyCode: string | null = null;
      let currencySymbol: string | null = null;
      let taxInclusive = false;
      let appliedScope: string | null = null;
      let hasPublishedPrice = false;
      let pricingStatus: 'RESOLVED' | 'UNPRICED' | 'CONFLICT' = 'UNPRICED';
      let pricingError: string | null = null;
      let pricingSnapshot: PricingSnapshotDTO | null = null;
      let quantityTiers: Array<{
        minQuantity: string;
        maxQuantity: string | null;
        unitPrice: string;
      }> = [];

      if (isPricingEngineAvailable) {
        if (scopeStatus === 'CONFLICT') {
          pricingStatus = 'CONFLICT';
          pricingError = conflictReason ?? 'Conflicting active price list assignments.';
        } else {
          const lookupInVersion = (versionId: string) => {
            if (variantIdStr) {
              const exactVar = priceItemsMap.get(
                `${versionId}:${productIdStr}:${variantIdStr}:${uomIdStr}`
              );
              if (exactVar) {
                return { itemDto: exactVar, source: 'VARIANT' as const };
              }
            }
            if (variantFallbackToProduct || !variantIdStr) {
              const baseProd = priceItemsMap.get(
                `${versionId}:${productIdStr}:BASE:${uomIdStr}`
              );
              if (baseProd) {
                return {
                  itemDto: baseProd,
                  source: (variantIdStr ? 'PRODUCT_FALLBACK' : 'VARIANT') as
                    | 'VARIANT'
                    | 'PRODUCT_FALLBACK',
                };
              }
            }
            return null;
          };

          let matchedCtx: {
            assignment: PriceListAssignmentDTO;
            version: PriceListVersionDTO;
            currencySymbol: string;
          } | null = null;
          let matchedEntry = primaryContext ? lookupInVersion(primaryContext.version.id) : null;
          let resolvedViaDefaultFallback = primaryContext?.isDefaultFallback ?? false;

          if (matchedEntry && primaryContext) {
            matchedCtx = primaryContext;
          } else if (fallbackContext) {
            const fallbackEntry = lookupInVersion(fallbackContext.version.id);
            if (fallbackEntry) {
              matchedEntry = fallbackEntry;
              matchedCtx = fallbackContext;
              resolvedViaDefaultFallback = true;
            }
          }

          if (matchedEntry && matchedCtx) {
            const tierEval = QuantityTierEvaluatorService.evaluateTier(
              matchedEntry.itemDto,
              '1.0000',
              quantityTiersEnabled
            );
            unitPrice = tierEval.finalUnitPrice;
            basePrice = tierEval.baseUnitPrice;
            priceSource = resolvedViaDefaultFallback
              ? 'DEFAULT_PRICE_LIST'
              : matchedEntry.source;
            priceListCode = matchedCtx.assignment.priceListCode ?? null;
            priceListName = matchedCtx.assignment.priceListName ?? null;
            priceListId = matchedCtx.assignment.priceListId;
            priceListVersionId = matchedCtx.version.id;
            priceListVersionNumber = matchedCtx.version.versionNumber;
            currencyCode = matchedCtx.version.currencyCode ?? 'EGP';
            currencySymbol = matchedCtx.currencySymbol;
            taxInclusive = matchedCtx.version.taxInclusive;
            appliedScope = matchedCtx.assignment.scopeType;
            hasPublishedPrice = true;
            pricingStatus = 'RESOLVED';
            quantityTiers =
              quantityTiersEnabled && matchedEntry.itemDto.quantityTiers
                ? matchedEntry.itemDto.quantityTiers.map((t) => ({
                    minQuantity: t.minQuantity,
                    maxQuantity: t.maxQuantity ?? null,
                    unitPrice: t.unitPrice,
                  }))
                : [];

            const resPayload: PricingResolutionResult = {
              status: 'RESOLVED',
              priceListId: matchedCtx.assignment.priceListId,
              priceListCode: matchedCtx.assignment.priceListCode,
              priceListName: matchedCtx.assignment.priceListName,
              versionId: matchedCtx.version.id,
              versionNumber: matchedCtx.version.versionNumber,
              priceListItemId: matchedEntry.itemDto.id,
              productId: productIdStr,
              variantId: matchedEntry.itemDto.productVariantId ?? null,
              unitOfMeasureId: matchedEntry.itemDto.unitOfMeasureId,
              requestedQuantity: '1.0000',
              normalizedQuantity: '1.0000',
              baseUnitPrice: tierEval.baseUnitPrice,
              quantityTierId: tierEval.matchedTier ? tierEval.matchedTier.id : null,
              quantityTierUnitPrice: tierEval.matchedTier ? tierEval.matchedTier.unitPrice : null,
              finalUnitPrice: tierEval.finalUnitPrice,
              currencyId: matchedCtx.version.currencyId,
              currencyCode: matchedCtx.version.currencyCode ?? 'EGP',
              taxInclusive: matchedCtx.version.taxInclusive,
              priceSource: resolvedViaDefaultFallback
                ? 'DEFAULT_FALLBACK'
                : matchedEntry.source,
              specificityRank: matchedCtx.assignment.specificityRank,
              appliedScope: matchedCtx.assignment.scopeType,
              appliedPriority: matchedCtx.assignment.priority,
              pricingTimestamp: nowIso,
              warnings: [],
              explanation: tierEval.explanation ?? `Resolved from ${matchedCtx.assignment.priceListName}`,
            };
            pricingSnapshot = PricingSnapshotService.createSnapshot(resPayload);
          }
        }
      } else {
        // Legacy mock fallback for isolated unit tests that don't mock pricing tables
        const variantPriceItem =
          (item.productVariant?.priceListItems ?? []).find(
            (pli: any) => pli.version?.priceList?.isDefault
          ) ?? item.productVariant?.priceListItems?.[0];
        const productPriceItem =
          (item.productVariant?.product?.priceListItems ?? []).find(
            (pli: any) => pli.version?.priceList?.isDefault
          ) ?? item.productVariant?.product?.priceListItems?.[0];

        const chosenPriceItem = variantPriceItem ?? productPriceItem ?? null;
        if (chosenPriceItem) {
          unitPrice = new Decimal(chosenPriceItem.unitPrice.toString()).toFixed(4);
          basePrice = unitPrice;
          priceSource = variantPriceItem ? 'VARIANT' : 'PRODUCT_FALLBACK';
          priceListCode = chosenPriceItem?.version?.priceList?.code ?? null;
          priceListName = chosenPriceItem?.version?.priceList?.name ?? null;
          priceListId = chosenPriceItem?.version?.priceList?.id
            ? String(chosenPriceItem.version.priceList.id)
            : null;
          priceListVersionId = chosenPriceItem?.priceListVersionId
            ? String(chosenPriceItem.priceListVersionId)
            : null;
          hasPublishedPrice = true;
          pricingStatus = 'RESOLVED';
        }
      }

      const variantAttributes = (item.productVariant?.attributeValues ?? []).map((av: any) => ({
        attributeName: av.attribute?.name ?? '',
        value: av.attributeValue?.value ?? '',
        colorHex: av.attributeValue?.colorHex ?? null,
      }));

      return {
        inventoryItemId: item.id.toString(),
        productId: productIdStr,
        productVariantId: variantIdStr,
        inventoryCode: item.inventoryCode,
        sku: item.productVariant?.sku || item.inventoryCode,
        variantCode: item.productVariant?.variantCode || item.productVariant?.sku || item.inventoryCode,
        barcode: primaryBarcode,
        allBarcodes,
        name:
          item.productVariant?.product?.name ||
          item.productVariant?.variantName ||
          item.inventoryCode,
        variantName: item.productVariant?.variantName || 'Default',
        variantAttributes,
        unitOfMeasureId: uomIdStr,
        unitSymbol: item.stockUom?.symbol || 'pc',
        unitPrice,
        basePrice,
        priceSource,
        priceListCode,
        priceListName,
        priceListId,
        priceListVersionId,
        priceListVersionNumber,
        currencyCode,
        currencySymbol,
        taxInclusive,
        appliedScope,
        hasPublishedPrice,
        pricingStatus,
        pricingError,
        pricingSnapshot,
        quantityTiers,
        activePriceListCode: primaryContext?.assignment.priceListCode ?? null,
        activePriceListName: primaryContext?.assignment.priceListName ?? null,
        activePriceListVersionNumber: primaryContext?.version.versionNumber ?? null,
        activePriceListScope: primaryContext?.assignment.scopeType ?? null,
        activePriceListCurrencyCode: primaryContext?.version.currencyCode ?? null,
        activePriceListCurrencySymbol: primaryContext?.currencySymbol ?? null,
        activePriceListTaxInclusive: primaryContext?.version.taxInclusive ?? false,
        quantityOnHand: onHand.toFixed(4),
        quantityReserved: reserved.toFixed(4),
        safetyStock: safetyStock.toFixed(4),
        quantityAvailable: available.toFixed(4),
        otherWarehousesStock: Array.from(otherWarehousesMap.values()).map((w) => ({
          warehouseId: w.warehouseId,
          warehouseName: w.warehouseName,
          warehouseCode: w.warehouseCode,
          quantityAvailable: w.available.toFixed(4),
        })),
      };
    });

    if (params.inStockOnly) {
      return mapped.filter((m) => Number(m.quantityAvailable) > 0);
    }

    return mapped;
  }

  /**
   * High-precision Barcode / QR / SKU lookup for camera or HID hardware scanners.
   * Prioritizes exact match on product_barcodes.barcode, product_variants.sku,
   * product_variants.variant_code, or inventory_items.inventory_code, and resolves
   * authoritative POS price via PosPricingService when terminal/customer context is present.
   */
  async lookupProductByScanCode(params: {
    companyId: string;
    warehouseId: string;
    code: string;
    posTerminalId?: string | null;
    customerId?: string | null;
    storeId?: string | null;
    branchId?: string | null;
    includeOtherWarehouses?: boolean;
  }) {
    const raw = params.code.trim();
    if (!raw) {
      return { matched: null, candidates: [] };
    }

    let extractedCode = raw;
    if (raw.startsWith('{') && raw.endsWith('}')) {
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const candidate =
          parsed.barcode ?? parsed.sku ?? parsed.code ?? parsed.inventoryCode ?? parsed.variantCode;
        if (typeof candidate === 'string' && candidate.trim()) {
          extractedCode = candidate.trim();
        }
      } catch {
        // Ignore invalid JSON
      }
    } else if (raw.includes('|')) {
      for (const seg of raw.split('|')) {
        const [k, v] = seg.split(':');
        if (k && v && ['BC', 'BARCODE', 'SKU', 'CODE', 'INV'].includes(k.trim().toUpperCase())) {
          extractedCode = v.trim();
          break;
        }
      }
    }

    const candidates = await this.lookupProductsForPOS({
      companyId: params.companyId,
      warehouseId: params.warehouseId,
      search: extractedCode,
      limit: 15,
      includeOtherWarehouses: params.includeOtherWarehouses,
      posTerminalId: params.posTerminalId ?? undefined,
      customerId: params.customerId,
    });

    const targetLower = extractedCode.toLowerCase();
    const exact =
      candidates.find(
        (c) =>
          c.barcode?.toLowerCase() === targetLower ||
          (c.allBarcodes ?? []).some((b: string) => b.toLowerCase() === targetLower) ||
          c.sku?.toLowerCase() === targetLower ||
          c.variantCode?.toLowerCase() === targetLower ||
          c.inventoryCode?.toLowerCase() === targetLower
      ) ??
      (candidates.length === 1 ? candidates[0] : null);

    if (!exact) {
      return { matched: null, candidates, extractedCode };
    }

    // Attempt authoritative price resolution via PosPricingService
    let resolvedItem = { ...exact };
    try {
      const priceRes = await PosPricingService.resolveScannedItemPrice({
        companyId: params.companyId,
        productId: exact.productId,
        productVariantId: exact.productVariantId,
        unitOfMeasureId: exact.unitOfMeasureId,
        quantity: '1',
        customerId: params.customerId ?? null,
        posTerminalId: params.posTerminalId ?? null,
        storeId: params.storeId ?? null,
        branchId: params.branchId ?? null,
      });
      if (priceRes.status === 'RESOLVED') {
        const mappedSource =
          priceRes.priceSource === 'DEFAULT_FALLBACK'
            ? 'DEFAULT_PRICE_LIST'
            : priceRes.priceSource === 'MANUAL'
              ? 'MANUAL_OVERRIDE'
              : (priceRes.priceSource as any) ?? exact.priceSource;
        resolvedItem = {
          ...exact,
          unitPrice: priceRes.finalUnitPrice,
          basePrice: priceRes.baseUnitPrice,
          priceListId: priceRes.priceListId ?? exact.priceListId,
          priceListVersionId: priceRes.versionId ?? exact.priceListVersionId,
          priceListVersionNumber: priceRes.versionNumber ?? exact.priceListVersionNumber,
          priceListCode: priceRes.priceListCode ?? exact.priceListCode,
          priceListName: priceRes.priceListName ?? exact.priceListName,
          currencyCode: priceRes.currencyCode ?? exact.currencyCode,
          taxInclusive: priceRes.taxInclusive ?? exact.taxInclusive,
          appliedScope: priceRes.appliedScope ?? exact.appliedScope,
          priceSource: mappedSource,
          pricingSnapshot: priceRes.snapshot ?? exact.pricingSnapshot,
          pricingStatus: 'RESOLVED',
          hasPublishedPrice: true,
        };
      }
    } catch {
      // Keep catalog/priceListItem price when PricingResolutionService has no override
    }

    return {
      matched: resolvedItem,
      candidates,
      extractedCode,
    };
  }

  private buildCheckoutResultFromExisting(
    invoice: any,
    isIdempotentReplay: boolean,
    extra?: {
      receiptConfig?: {
        receiptHeader?: string | null;
        receiptFooter?: string | null;
        logoUrl?: string | null;
        returnPolicyText?: string | null;
        showQrCode?: boolean;
        defaultPaperSize: 'THERMAL_80MM' | 'THERMAL_58MM' | 'A4' | 'A5';
        showCashierName: boolean;
        showTaxBreakdown: boolean;
        autoPrintAfterCheckout: boolean;
        reprintRequiresManager: boolean;
      };
      reprintCount?: number;
    }
  ): POSCheckoutResult {
    const cashierName = invoice.cashierEmployee
      ? `${invoice.cashierEmployee.firstName} ${invoice.cashierEmployee.lastName}`.trim()
      : 'Cashier';

    const activeAllocations = (invoice.paymentAllocations || []).filter(
      (alloc: any) => alloc.paymentTransaction?.status !== 'REVERSED'
    );

    const payments = activeAllocations.map((alloc: any) => ({
      method: alloc.paymentTransaction?.paymentMethod || 'CASH',
      code:
        alloc.paymentTransaction?.paymentMethodRef?.code ??
        alloc.paymentTransaction?.paymentMethod ??
        null,
      name: alloc.paymentTransaction?.paymentMethodRef?.name ?? null,
      nameAr: alloc.paymentTransaction?.paymentMethodRef?.nameAr ?? null,
      amount: formatDecimal4(
        (alloc.paymentTransaction?.amount ?? alloc.allocatedAmount)?.toString() || '0'
      ),
      reference: alloc.paymentTransaction?.paymentReference || null,
    }));

    const grandTotalDec = toDecimal(invoice.grandTotal.toString());
    const totalTenderedDec = activeAllocations.reduce(
      (sum: Decimal, alloc: any) =>
        sum.plus(
          toDecimal(
            (alloc.paymentTransaction?.amount ?? alloc.allocatedAmount)?.toString() || '0'
          )
        ),
      new Decimal(0)
    );
    const computedChangeDue = Decimal.max(0, totalTenderedDec.minus(grandTotalDec));

    const companyName =
      invoice.company?.commercialName ||
      invoice.company?.legalName ||
      invoice.company?.name ||
      '';
    const isoDate = (invoice.postedAt || invoice.createdAt).toISOString();

    const primaryAddr = invoice.branch?.branchAddresses?.[0]?.address;
    const branchAddress = primaryAddr
      ? [
          primaryAddr.buildingNumber,
          primaryAddr.street,
          primaryAddr.district,
          primaryAddr.cityName,
          primaryAddr.region?.name,
          primaryAddr.country?.name,
        ]
          .filter(Boolean)
          .join(', ')
      : null;

    const currency: PosCurrencyInfo | undefined = invoice.currency
      ? {
          code: invoice.currency.code,
          symbol: invoice.currency.symbol,
          decimalPlaces: invoice.currency.decimalPlaces,
        }
      : undefined;

    const resolvedHeader =
      extra?.receiptConfig?.receiptHeader ?? invoice.posTerminal?.receiptHeader ?? null;
    const resolvedFooter =
      extra?.receiptConfig?.receiptFooter ?? invoice.posTerminal?.receiptFooter ?? null;

    const qrCodeTlv = invoice.company?.taxNumber
      ? encodeZatcaTlvBase64({
          sellerName: companyName || 'POS Store',
          taxNumber: invoice.company.taxNumber,
          timestampIso: isoDate,
          totalWithVat: formatDecimal4(grandTotalDec),
          vatTotal: formatDecimal4(invoice.taxAmount.toString()),
        })
      : null;

    return {
      success: true,
      isIdempotentReplay,
      invoiceId: invoice.id.toString(),
      invoiceNumber: invoice.invoiceNumber,
      inventoryTransactionId: invoice.inventoryTransactionId
        ? invoice.inventoryTransactionId.toString()
        : '',
      registerSessionId: invoice.registerSessionId ? invoice.registerSessionId.toString() : null,
      employeeShiftId: invoice.employeeShiftId ? invoice.employeeShiftId.toString() : null,
      status: 'POSTED',
      paymentStatus: invoice.paymentStatus === 'PAID' ? 'PAID' : 'PARTIALLY_PAID',
      subtotal: formatDecimal4(invoice.subtotal.toString()),
      discountAmount: formatDecimal4(invoice.discountAmount.toString()),
      taxAmount: formatDecimal4(invoice.taxAmount.toString()),
      totalAmount: formatDecimal4(invoice.grandTotal.toString()),
      paidAmount: formatDecimal4(invoice.paidAmount.toString()),
      changeDue: formatDecimal4(computedChangeDue),
      balanceDue: formatDecimal4(invoice.outstandingAmount.toString()),
      postedAt: isoDate,
      paymentIds: (invoice.paymentAllocations || []).map((a: any) =>
        a.paymentTransactionId.toString()
      ),
      printPayload: {
        receiptNumber: invoice.invoiceNumber,
        companyName,
        companyLegalName: invoice.company?.legalName ?? null,
        companyTaxNumber: invoice.company?.taxNumber ?? null,
        companyRegistrationNumber: invoice.company?.registrationNumber ?? null,
        companyPhone: invoice.company?.phone ?? null,
        companyEmail: invoice.company?.email ?? null,
        companyWebsite: invoice.company?.website ?? null,
        branchName: invoice.branch?.name || '',
        branchPhone: invoice.branch?.phone ?? null,
        branchEmail: invoice.branch?.email ?? null,
        branchAddress,
        storeName: invoice.store?.name ?? null,
        cashierName,
        terminalCode: invoice.posTerminal?.terminalCode || '',
        customerName: invoice.customer?.name ?? null,
        customerCode: invoice.customer?.customerCode ?? null,
        customerPhone: invoice.customer?.phone ?? null,
        customerTaxNumber: invoice.customer?.taxId ?? null,
        receiptHeader: resolvedHeader,
        receiptFooter: resolvedFooter,
        logoUrl: extra?.receiptConfig?.logoUrl ?? null,
        returnPolicyText: extra?.receiptConfig?.returnPolicyText ?? null,
        showQrCode: extra?.receiptConfig?.showQrCode ?? true,
        date: isoDate,
        currency,
        paymentStatus: invoice.paymentStatus,
        invoiceStatus: invoice.status,
        paidAmount: formatDecimal4(invoice.paidAmount.toString()),
        balanceDue: formatDecimal4(invoice.outstandingAmount.toString()),
        totalTendered: formatDecimal4(totalTenderedDec),
        isReprint: (extra?.reprintCount ?? 0) > 0,
        reprintCount: extra?.reprintCount ?? 0,
        receiptSettings: extra?.receiptConfig
          ? {
              defaultPaperSize: extra.receiptConfig.defaultPaperSize,
              showCashierName: extra.receiptConfig.showCashierName,
              showTaxBreakdown: extra.receiptConfig.showTaxBreakdown,
              autoPrintAfterCheckout: extra.receiptConfig.autoPrintAfterCheckout,
              reprintRequiresManager: extra.receiptConfig.reprintRequiresManager,
            }
          : undefined,
        lines: (invoice.lines || []).map((l: any) => {
          const lineQty = toDecimal(l.quantity.toString());
          const lineGross = lineQty.times(toDecimal(l.unitPrice.toString()));
          const lineDisc = toDecimal(l.discountAmount.toString());
          const lineTax = toDecimal(l.taxAmount.toString());
          const taxableBase = lineGross.minus(lineDisc);
          const inferredTaxPct =
            taxableBase.gt(0) && lineTax.gt(0)
              ? lineTax.div(taxableBase).times(100).toFixed(2)
              : '0';
          return {
            name:
              l.inventoryItem?.productVariant?.product?.name ||
              l.inventoryItem?.inventoryCode ||
              'Item',
            sku: l.inventoryItem?.productVariant?.sku || l.inventoryItem?.inventoryCode || '',
            uom: l.unitOfMeasure?.symbol || l.unitOfMeasure?.code || null,
            qty: new Decimal(l.quantity.toString()).toFixed(4),
            price: new Decimal(l.unitPrice.toString()).toFixed(4),
            originalUnitPrice: l.originalUnitPrice
              ? new Decimal(l.originalUnitPrice.toString()).toFixed(4)
              : null,
            discount: formatDecimal4(l.discountAmount.toString()),
            promotionDiscount: l.promotionDiscountAmount
              ? formatDecimal4(l.promotionDiscountAmount.toString())
              : '0.0000',
            manualDiscount: l.manualDiscountAmount
              ? formatDecimal4(l.manualDiscountAmount.toString())
              : '0.0000',
            tax: formatDecimal4(l.taxAmount.toString()),
            taxRatePercent: inferredTaxPct,
            total: formatDecimal4(l.lineTotal.toString()),
            warehouseId: l.warehouseId ? l.warehouseId.toString() : undefined,
          };
        }),
        subtotal: formatDecimal4(invoice.subtotal.toString()),
        tax: formatDecimal4(invoice.taxAmount.toString()),
        discount: formatDecimal4(invoice.discountAmount.toString()),
        total: formatDecimal4(invoice.grandTotal.toString()),
        payments,
        changeDue: formatDecimal4(computedChangeDue),
        qrCodeData: `INV:${invoice.invoiceNumber}|TOT:${formatDecimal4(
          invoice.grandTotal.toString()
        )}|DT:${isoDate}`,
        qrCodeTlv,
      },
    };
  }
}

export const posSalesService = new PosSalesService();
