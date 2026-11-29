/**
 * Core Refund Management Domain Service (Phase 3 - US1).
 * Handles eligible invoice lookup, transactional refund creation with `SELECT ... FOR UPDATE`
 * quantity locking, draft editing, submission/auto-approval, cancellation, scoped querying,
 * EventOutbox publishing, and SecurityAuditLog recording.
 */

import Decimal from "decimal.js";
import type {
  Prisma,
  RefundSource,
  RefundStatus,
  RefundType,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { DocumentSequenceService } from "@/modules/documents/services/document-sequence.service";
import { documentSequenceService } from "@/modules/documents/services/document-sequence.service";
import { salesInvoiceService } from "@/modules/sales/services/sales-invoice.service";
import type {
  CreateRefundRequestInput,
  ExecuteExchangeInput,
  ListRefundsQuery,
  PreviewRefundEvaluationInput,
  SubmitRefundInput,
  UpdateDraftRefundInput,
} from "../schemas/refund.schema";
import type {
  EligibleInvoiceDTO,
  EligibleInvoiceSummaryDTO,
  RefundFormOptionsDTO,
  RefundPreviewEvaluationDTO,
  RefundRequestDTO,
  RefundStatusHistoryDTO,
} from "../types/refund.types";
import {
  refundAuthorizationService,
  type RefundActorContext,
  RefundForbiddenError,
} from "./refund-authorization.service";
import { refundCalculationService } from "./refund-calculation.service";
import { refundPolicyService } from "./refund-policy.service";
import {
  assertWorkflowTransition,
  recordRefundStatusHistory,
} from "./refund-status.service";
import {
  isLinkedToSalesReturn,
  syncLinkedSalesReturnInTx,
} from "./refund-sales-return-sync.service";
import { mapRefundToDto } from "../utils/refund-mapper";

export class RefundNotFoundError extends Error {
  readonly code = "REFUND_NOT_FOUND";
  readonly status = 404;
  constructor(message: string) {
    super(message);
    this.name = "RefundNotFoundError";
  }
}

export class RefundConflictError extends Error {
  readonly code = "REFUND_CONFLICT";
  readonly status = 409;
  constructor(message: string) {
    super(message);
    this.name = "RefundConflictError";
  }
}

export class RefundValidationError extends Error {
  readonly code = "REFUND_VALIDATION_ERROR";
  readonly status = 422;
  constructor(message: string) {
    super(message);
    this.name = "RefundValidationError";
  }
}

const sequenceService = new DocumentSequenceService();

const REFUND_DETAIL_INCLUDE = {
  customer: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  salesInvoice: { select: { id: true, invoiceNumber: true } },
  reason: { select: { id: true, code: true, nameEn: true, nameAr: true } },
  createdByEmployee: { select: { id: true, firstName: true, lastName: true } },
  approvedByEmployee: { select: { id: true, firstName: true, lastName: true } },
  items: {
    include: {
      product: { select: { id: true, name: true, primarySku: true } },
      variant: { select: { id: true, sku: true } },
    },
    orderBy: { id: "asc" as const },
  },
  approvals: {
    include: {
      requestedByEmployee: {
        select: { id: true, firstName: true, lastName: true },
      },
      assignedApproverEmployee: {
        select: { id: true, firstName: true, lastName: true },
      },
      approvedByEmployee: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
    orderBy: { approvalLevel: "asc" as const },
  },
  payments: {
    include: { attempts: { orderBy: { attemptNumber: "asc" as const } } },
    orderBy: { id: "asc" as const },
  },
  inspections: { orderBy: { inspectedAt: "desc" as const } },
  dispositions: { orderBy: { processedAt: "desc" as const } },
  statusHistory: {
    include: {
      changedByEmp: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: { createdAt: "desc" as const },
  },
} satisfies Prisma.RefundRequestInclude;

export class RefundService {
  /**
   * Resolves an invoice and returns full line-level sold, returned, and remaining refundable quantities.
   */
  async getEligibleInvoice(
    actor: RefundActorContext,
    invoiceIdOrNumber: string,
  ): Promise<EligibleInvoiceDTO> {
    const isNumeric = /^\d+$/.test(invoiceIdOrNumber);
    const invoice = await prisma.salesInvoice.findFirst({
      where: {
        companyId: actor.companyId,
        ...(isNumeric
          ? { id: BigInt(invoiceIdOrNumber) }
          : { invoiceNumber: invoiceIdOrNumber }),
      },
      include: {
        customer: { select: { id: true, name: true } },
        currency: { select: { id: true, code: true } },
        lines: {
          include: {
            inventoryItem: {
              include: {
                productVariant: {
                  include: {
                    product: {
                      select: {
                        id: true,
                        name: true,
                        primarySku: true,
                        categoryId: true,
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { id: "asc" },
        },
        refundRequests: {
          where: { status: { notIn: ["CANCELLED", "REJECTED"] } },
          select: { totalAmount: true },
        },
      },
    });

    if (!invoice) {
      throw new RefundNotFoundError(
        `Sales invoice "${invoiceIdOrNumber}" was not found`,
      );
    }

    await refundAuthorizationService.assertBranchAccess(
      actor,
      invoice.branchId,
    );

    const policy = await refundPolicyService
      .evaluatePolicy({
        companyId: actor.companyId,
        branchId: invoice.branchId,
        salesChannelId: invoice.salesChannelId,
        refundType: "PARTIAL_REFUND",
        invoiceDate: invoice.invoiceDate,
        requestedTotalAmount: "0.0000",
        hasPolicyOverride: true, // Query mode only checks window without throwing
        overrideReason: "eligibility_lookup",
      })
      .catch(async () => ({
        maxReturnDays: 14,
        daysSinceInvoice: Math.max(
          0,
          Math.floor(
            (Date.now() - invoice.invoiceDate.getTime()) /
              (1000 * 60 * 60 * 24),
          ),
        ),
        withinReturnWindow: false,
      }));

    const alreadyRefundedTotal = invoice.refundRequests.reduce(
      (acc, r) => acc.plus(new Decimal(r.totalAmount.toString())),
      new Decimal(0),
    );

    return {
      id: invoice.id.toString(),
      invoiceNumber: invoice.invoiceNumber,
      invoiceDate: invoice.invoiceDate.toISOString(),
      status: invoice.status,
      branchId: invoice.branchId.toString(),
      storeId: invoice.storeId ?? null,
      warehouseId: invoice.warehouseId.toString(),
      customerId: invoice.customerId ? invoice.customerId.toString() : null,
      customerName: invoice.customer?.name ?? null,
      currencyId: invoice.currencyId,
      currencyCode: invoice.currency?.code ?? "EGP",
      exchangeRate: new Decimal(invoice.exchangeRate.toString()).toFixed(6),
      subtotal: new Decimal(invoice.subtotal.toString()).toFixed(4),
      discountAmount: new Decimal(invoice.discountAmount.toString()).toFixed(4),
      taxAmount: new Decimal(invoice.taxAmount.toString()).toFixed(4),
      grandTotal: new Decimal(invoice.grandTotal.toString()).toFixed(4),
      alreadyRefundedTotal: alreadyRefundedTotal.toFixed(4),
      withinReturnWindow: policy.withinReturnWindow,
      daysSinceInvoice: policy.daysSinceInvoice ?? 0,
      maxReturnDays: policy.maxReturnDays,
      lines: invoice.lines.map((line) => {
        const sold = new Decimal(line.quantity.toString());
        const returned = new Decimal(line.returnedQuantity.toString());
        const remaining = Decimal.max(new Decimal(0), sold.minus(returned));
        const product = line.inventoryItem.productVariant.product;
        return {
          salesItemId: line.id.toString(),
          productId: product.id.toString(),
          variantId: line.inventoryItem.productVariantId.toString(),
          inventoryItemId: line.inventoryItemId.toString(),
          unitId: line.unitOfMeasureId.toString(),
          productName: product.name,
          sku: line.inventoryItem.productVariant.sku ?? product.primarySku,
          soldQuantity: sold.toFixed(4),
          returnedQuantity: returned.toFixed(4),
          remainingRefundableQuantity: remaining.toFixed(4),
          unitPrice: new Decimal(line.unitPrice.toString()).toFixed(4),
          discountAmount: new Decimal(line.discountAmount.toString()).toFixed(
            4,
          ),
          taxAmount: new Decimal(line.taxAmount.toString()).toFixed(4),
          lineTotal: new Decimal(line.lineTotal.toString()).toFixed(4),
          isGiftLine: line.isGiftLine,
        };
      }),
    };
  }

  /**
   * Lists refund requests with strict tenant + role/branch/own ABAC scope filtering.
   */
  async listRefunds(actor: RefundActorContext, query: ListRefundsQuery) {
    const scopeFilter =
      await refundAuthorizationService.buildRequestScopeFilter(actor);
    const where: Prisma.RefundRequestWhereInput = {
      ...(scopeFilter as Prisma.RefundRequestWhereInput),
      ...(query.branchId ? { branchId: BigInt(query.branchId) } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
      ...(query.inventoryStatus
        ? { inventoryStatus: query.inventoryStatus }
        : {}),
      ...(query.refundSource ? { refundSource: query.refundSource } : {}),
      ...(query.refundType ? { refundType: query.refundType } : {}),
      ...(query.dateFrom || query.dateTo
        ? {
            createdAt: {
              ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
              ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { refundNumber: { contains: query.search, mode: "insensitive" } },
              {
                salesInvoice: {
                  invoiceNumber: {
                    contains: query.search,
                    mode: "insensitive",
                  },
                },
              },
              {
                customer: {
                  name: { contains: query.search, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    };

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const skip = (page - 1) * pageSize;
    const [items, total] = await Promise.all([
      prisma.refundRequest.findMany({
        where,
        include: REFUND_DETAIL_INCLUDE,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.refundRequest.count({ where }),
    ]);

    return {
      items: items.map(mapRefundToDto),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /**
   * Retrieves full refund request detail enforcing tenant & scope checks.
   */
  async getRefundById(
    actor: RefundActorContext,
    refundId: string | bigint,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId);
    const record = await prisma.refundRequest.findFirst({
      where: { id, companyId: actor.companyId },
      include: REFUND_DETAIL_INCLUDE,
    });

    if (!record) {
      throw new RefundNotFoundError(
        `Refund request ${refundId.toString()} not found`,
      );
    }

    const scope = await refundAuthorizationService.resolveScope(actor);
    if (scope.viewLevel === "OWN" && record.createdBy !== actor.employeeId) {
      throw new RefundForbiddenError(
        "You can only view refund requests you created",
      );
    }
    if (
      scope.viewLevel === "BRANCH" &&
      !scope.allowedBranchIds.includes(record.branchId)
    ) {
      throw new RefundForbiddenError(
        "Branch access denied for this refund request",
      );
    }

    return mapRefundToDto(record);
  }

  /**
   * Returns append-only status history rows for a refund request.
   */
  async getRefundHistory(
    actor: RefundActorContext,
    refundId: string | bigint,
  ): Promise<RefundStatusHistoryDTO[]> {
    const detail = await this.getRefundById(actor, refundId);
    return detail.statusHistory ?? [];
  }

  /**
   * Creates a refund request (either DRAFT or submitted immediately), locking referenced
   * `sales_invoice_lines` with `SELECT ... FOR UPDATE` and reserving `returned_quantity` atomically.
   */
  async createRefundRequest(
    actor: RefundActorContext,
    input: CreateRefundRequestInput,
    options?: { requireAssignedApprovers?: boolean },
  ): Promise<RefundRequestDTO> {
    const branchId = BigInt(input.branchId);
    await refundAuthorizationService.assertPermission(
      actor,
      "refunds.request.create",
      {
        branchId,
      },
    );

    // Idempotency replay check
    if (input.idempotencyKey) {
      const existing = await prisma.refundRequest.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: REFUND_DETAIL_INCLUDE,
      });
      if (existing) {
        if (existing.companyId !== actor.companyId) {
          throw new RefundForbiddenError(
            "Idempotency key belongs to another tenant",
          );
        }
        return mapRefundToDto(existing);
      }
    }

    const createdId = await prisma.$transaction(async (tx) => {
      const reason = input.reasonId
        ? await tx.refundReason.findFirst({
            where: {
              id: BigInt(input.reasonId),
              companyId: actor.companyId,
              isActive: true,
            },
          })
        : null;

      if (input.reasonId && !reason) {
        throw new RefundValidationError(
          "Selected refund reason is invalid or inactive",
        );
      }
      if (
        input.submitImmediately &&
        options?.requireAssignedApprovers &&
        !reason
      ) {
        throw new RefundValidationError(
          "A valid active refund reason is required before submitting.",
        );
      }

      let invoice:
        | (Awaited<ReturnType<typeof tx.salesInvoice.findFirst>> & {
            lines?: Array<Record<string, unknown>>;
          })
        | null = null;
      let lockedInvoiceLines: Array<{
        id: bigint;
        productId: bigint;
        variantId: bigint;
        inventoryItemId: bigint;
        unitId: bigint;
        categoryId: bigint | null;
        quantity: string;
        returnedQuantity: string;
        unitPrice: string;
        discountAmount: string;
        taxAmount: string;
        lineTotal: string;
      }> = [];

      if (input.salesInvoiceId) {
        const invoiceIdBig = BigInt(input.salesInvoiceId);
        invoice = await tx.salesInvoice.findFirst({
          where: { id: invoiceIdBig, companyId: actor.companyId },
        });
        if (!invoice) {
          throw new RefundNotFoundError(
            `Sales invoice ${input.salesInvoiceId} not found`,
          );
        }
        if (invoice.status === "CANCELLED") {
          throw new RefundValidationError(
            `Invoice ${invoice.invoiceNumber} with status ${invoice.status} is not eligible for refund`,
          );
        }

        // Acquire PostgreSQL row-level exclusive lock on sales_invoice_lines to block concurrent over-refunding
        const rawLines = await tx.$queryRaw<
          Array<{
            id: bigint;
            inventory_item_id: bigint;
            unit_of_measure_id: bigint;
            quantity: { toString(): string };
            returned_quantity: { toString(): string };
            unit_price: { toString(): string };
            discount_amount: { toString(): string };
            tax_amount: { toString(): string };
            line_total: { toString(): string };
          }>
        >`
          SELECT id, inventory_item_id, unit_of_measure_id, quantity, returned_quantity,
                 unit_price, discount_amount, tax_amount, line_total
          FROM public.sales_invoice_lines
          WHERE sales_invoice_id = ${invoiceIdBig}
          ORDER BY id ASC
          FOR UPDATE
        `;

        const invItemIds = rawLines.map((l) => l.inventory_item_id);
        const invItems = await tx.inventoryItem.findMany({
          where: { id: { in: invItemIds } },
          include: {
            productVariant: {
              include: { product: { select: { id: true, categoryId: true } } },
            },
          },
        });
        const invMap = new Map(invItems.map((ii) => [ii.id.toString(), ii]));

        lockedInvoiceLines = rawLines.map((rl) => {
          const ii = invMap.get(rl.inventory_item_id.toString())!;
          return {
            id: rl.id,
            productId: ii.productVariant.product.id,
            variantId: ii.productVariantId,
            inventoryItemId: rl.inventory_item_id,
            unitId: rl.unit_of_measure_id,
            categoryId: ii.productVariant.product.categoryId,
            quantity: rl.quantity.toString(),
            returnedQuantity: rl.returned_quantity.toString(),
            unitPrice: rl.unit_price.toString(),
            discountAmount: rl.discount_amount.toString(),
            taxAmount: rl.tax_amount.toString(),
            lineTotal: rl.line_total.toString(),
          };
        });
      }

      const isOrderBackedCancellation =
        input.refundType === "ORDER_CANCELLATION" &&
        Boolean(input.salesOrderId);
      const effectiveIsWithoutInvoice = Boolean(
        input.isWithoutInvoice || (!invoice && !isOrderBackedCancellation),
      );

      let orderLinePriceMap = new Map<string, string>();
      if (isOrderBackedCancellation && input.salesOrderId) {
        const orderLines = await tx.salesOrderLine.findMany({
          where: { salesOrderId: BigInt(input.salesOrderId) },
          select: { id: true, unitPrice: true },
        });
        orderLinePriceMap = new Map(
          orderLines.map((ol) => [ol.id.toString(), ol.unitPrice.toString()]),
        );
      }

      // Calculate precision decimal totals
      const calcResult =
        invoice && !effectiveIsWithoutInvoice
          ? await refundCalculationService.calculateInvoiceRefund(tx, {
              companyId: actor.companyId,
              salesInvoiceId: invoice.id,
              invoiceSubtotal: invoice.subtotal,
              invoiceHeaderDiscountAmount: invoice.discountAmount,
              invoiceGrandTotal: invoice.grandTotal,
              invoiceLines: lockedInvoiceLines,
              requestedLines: input.items.map((it) => ({
                salesItemId: it.salesItemId ? BigInt(it.salesItemId) : null,
                salesOrderLineId: it.salesOrderLineId
                  ? BigInt(it.salesOrderLineId)
                  : null,
                productId: BigInt(it.productId),
                variantId: it.variantId ? BigInt(it.variantId) : null,
                inventoryItemId: BigInt(it.inventoryItemId),
                unitId: BigInt(it.unitId),
                quantity: it.quantity,
              })),
            })
          : refundCalculationService.calculateManualLines(
              input.items.map((it) => ({
                salesItemId: it.salesItemId ? BigInt(it.salesItemId) : null,
                salesOrderLineId: it.salesOrderLineId
                  ? BigInt(it.salesOrderLineId)
                  : null,
                productId: BigInt(it.productId),
                variantId: it.variantId ? BigInt(it.variantId) : null,
                inventoryItemId: BigInt(it.inventoryItemId),
                unitId: BigInt(it.unitId),
                quantity: it.quantity,
                manualUnitPrice:
                  it.manualUnitPrice ??
                  (it.salesOrderLineId
                    ? orderLinePriceMap.get(it.salesOrderLineId)
                    : undefined) ??
                  "0.0000",
                manualDiscountAmount: "0.0000",
                manualTaxAmount: "0.0000",
              })),
            );

      // Evaluate policy gates (return window, approval requirement, physical return & inspection)
      const categoryIds = lockedInvoiceLines
        .map((l) => l.categoryId)
        .filter((cid): cid is bigint => cid !== null);

      const policyEval = await refundPolicyService.evaluatePolicy(
        {
          companyId: actor.companyId,
          branchId,
          salesChannelId:
            input.salesChannelId ?? invoice?.salesChannelId ?? null,
          productCategoryIds: categoryIds,
          refundType: input.refundType as RefundType,
          invoiceDate: invoice?.invoiceDate ?? null,
          requestedTotalAmount: calcResult.totalAmount,
          isWithoutInvoice: effectiveIsWithoutInvoice,
          isWithoutReturn: input.refundType === "REFUND_WITHOUT_RETURN",
          reasonRequiresApproval: reason?.requiresApproval ?? false,
          reasonRequiresPhysicalReturn: reason?.requiresPhysicalReturn ?? true,
          reasonRequiresInspection: reason?.requiresInspection ?? true,
          hasPolicyOverride: Boolean(
            input.hasPolicyOverride ?? input.policyOverrideApplied,
          ),
          overrideReason:
            input.overrideReason ?? input.policyOverrideReason ?? null,
          actor,
        },
        tx,
      );

      // Reserve returned_quantity on sales_invoice_lines atomically so concurrent requests cannot double-count
      if (invoice && !input.isWithoutInvoice) {
        const lineQtyBySalesItem = new Map<string, Decimal>();
        for (const l of calcResult.lines) {
          if (l.salesItemId) {
            const k = l.salesItemId.toString();
            const prev = lineQtyBySalesItem.get(k) ?? new Decimal(0);
            lineQtyBySalesItem.set(k, prev.plus(new Decimal(l.quantity)));
          }
        }
        for (const [salesItemIdStr, qtyDec] of lineQtyBySalesItem.entries()) {
          await tx.salesInvoiceLine.update({
            where: { id: BigInt(salesItemIdStr) },
            data: {
              returnedQuantity: {
                increment: qtyDec.toFixed(4),
              },
            },
          });
        }
      }

      const refundNumber = await sequenceService.nextNumber(
        {
          companyId: actor.companyId,
          branchId,
          terminalId: input.posTerminalId ?? undefined,
          documentType: "REFUND",
        },
        tx,
      );

      const submitImmediately = input.submitImmediately ?? false;
      const initialStatus: RefundStatus = !submitImmediately
        ? "DRAFT"
        : policyEval.requiresApproval
          ? "PENDING_APPROVAL"
          : "APPROVED";

      const requiresPhysicalReturn = policyEval.requiresPhysicalReturn;
      const initialInventoryStatus = requiresPhysicalReturn
        ? "NOT_RECEIVED"
        : "PROCESSED";
      const initialPaymentStatus = "NOT_STARTED";

      const created = await tx.refundRequest.create({
        data: {
          companyId: actor.companyId,
          refundNumber,
          salesInvoiceId: invoice?.id ?? null,
          salesOrderId: input.salesOrderId
            ? BigInt(input.salesOrderId)
            : (invoice?.salesOrderId ?? null),
          customerId: input.customerId
            ? BigInt(input.customerId)
            : (invoice?.customerId ?? null),
          branchId,
          storeId: input.storeId ?? invoice?.storeId ?? null,
          posTerminalId: input.posTerminalId ?? invoice?.posTerminalId ?? null,
          cashSessionId: input.cashSessionId
            ? BigInt(input.cashSessionId)
            : (invoice?.posSessionId ?? null),
          registerSessionId: input.registerSessionId
            ? BigInt(input.registerSessionId)
            : (invoice?.registerSessionId ?? null),
          salesChannelId:
            input.salesChannelId ?? invoice?.salesChannelId ?? null,
          refundSource: input.refundSource as RefundSource,
          refundType: input.refundType as RefundType,
          status: initialStatus,
          paymentStatus: initialPaymentStatus,
          inventoryStatus: initialInventoryStatus,
          requiresPhysicalReturn,
          requiresInspection: policyEval.requiresInspection,
          isWithoutInvoice: effectiveIsWithoutInvoice,
          policyOverrideApplied: policyEval.appliedOverride,
          policyOverrideReason:
            input.overrideReason ?? input.policyOverrideReason ?? null,
          currencyId: input.currencyId ?? invoice?.currencyId ?? 1,
          exchangeRate:
            input.exchangeRate ??
            invoice?.exchangeRate?.toString() ??
            "1.000000",
          subtotal: calcResult.subtotal,
          discountAmount: calcResult.discountAmount,
          promotionClawbackAmount: calcResult.promotionClawbackAmount,
          taxAmount: calcResult.taxAmount,
          totalAmount: calcResult.totalAmount,
          approvedAmount:
            initialStatus === "APPROVED" ? calcResult.totalAmount : "0.0000",
          refundedAmount: "0.0000",
          reasonId: reason?.id ?? null,
          notes: input.notes ?? null,
          idempotencyKey: input.idempotencyKey ?? null,
          createdBy: actor.employeeId,
          submittedAt: submitImmediately ? new Date() : null,
          approvedAt: initialStatus === "APPROVED" ? new Date() : null,
        },
      });

      for (let i = 0; i < calcResult.lines.length; i++) {
        const calcLine = calcResult.lines[i];
        const rawInput = input.items[i];
        await tx.refundItem.create({
          data: {
            refundId: created.id,
            salesItemId: calcLine.salesItemId,
            salesOrderLineId: calcLine.salesOrderLineId,
            productId: calcLine.productId,
            variantId: calcLine.variantId,
            inventoryItemId: calcLine.inventoryItemId,
            unitId: calcLine.unitId,
            quantity: calcLine.quantity,
            unitPrice: calcLine.unitPrice,
            discountAmount: calcLine.discountAmount,
            promotionClawbackAmount: calcLine.promotionClawbackAmount,
            taxAmount: calcLine.taxAmount,
            refundAmount: calcLine.refundAmount,
            reasonId: rawInput.reasonId ? BigInt(rawInput.reasonId) : null,
            condition: rawInput.condition ?? "GOOD",
            batchId: rawInput.batchId ? BigInt(rawInput.batchId) : null,
            serialNumbers: rawInput.serialNumbers ?? undefined,
            notes: rawInput.notes ?? null,
          },
        });
      }

      let assignedApproverMap = new Map<number, bigint>();
      if (submitImmediately && policyEval.requiresApproval) {
        const levels = Math.max(1, policyEval.approvalLevelsRequired);
        const shouldValidateApprovers =
          Boolean(options?.requireAssignedApprovers) ||
          Boolean(
            input.assignedApprovers && input.assignedApprovers.length > 0,
          );

        if (shouldValidateApprovers) {
          assignedApproverMap =
            await refundAuthorizationService.validateAssignedApprovers(
              actor,
              {
                branchId,
                totalAmount: calcResult.totalAmount,
                refundType: input.refundType as RefundType,
                isWithoutInvoice: effectiveIsWithoutInvoice,
                hasPolicyOverride: policyEval.appliedOverride,
                approvalLevelsRequired: levels,
              },
              input.assignedApprovers,
              Boolean(options?.requireAssignedApprovers),
            );
        }

        for (let lvl = 1; lvl <= levels; lvl++) {
          await tx.refundApproval.create({
            data: {
              refundId: created.id,
              approvalLevel: lvl,
              policyRuleId: policyEval.policyRuleId,
              requestedBy: actor.employeeId,
              assignedApproverId: assignedApproverMap.get(lvl) ?? null,
              decision: "PENDING",
            },
          });
        }
      }

      await recordRefundStatusHistory(tx, {
        refundId: created.id,
        previousStatus: null,
        newStatus: initialStatus,
        changedBy: actor.employeeId,
        changeReason: submitImmediately
          ? "Created and submitted refund request"
          : "Saved draft",
        metadata: {
          refundType: input.refundType,
          totalAmount: calcResult.totalAmount,
          requiresApproval: policyEval.requiresApproval,
        },
      });

      const eventType =
        initialStatus === "PENDING_APPROVAL"
          ? "refund.approval_required"
          : initialStatus === "APPROVED"
            ? "refund.approved"
            : "refund.requested";

      const level1AssignedApproverId = assignedApproverMap.get(1) ?? null;

      await tx.eventOutbox.create({
        data: {
          eventType,
          aggregateType: "RefundRequest",
          aggregateId: created.id.toString(),
          payload: {
            companyId: actor.companyId.toString(),
            branchId: branchId.toString(),
            refundId: created.id.toString(),
            refundNumber,
            refundType: input.refundType,
            refundSource: input.refundSource,
            status: initialStatus,
            paymentStatus: initialPaymentStatus,
            inventoryStatus: initialInventoryStatus,
            totalAmount: calcResult.totalAmount,
            currencyId: created.currencyId,
            actorEmployeeId: actor.employeeId.toString(),
            ...(initialStatus === "PENDING_APPROVAL"
              ? {
                  approvalLevel: 1,
                  requestedBy: actor.employeeId.toString(),
                  policyRuleId: policyEval.policyRuleId,
                  ...(level1AssignedApproverId
                    ? {
                        assignedApproverId: level1AssignedApproverId.toString(),
                      }
                    : {}),
                }
              : {}),
          },
        },
      });

      await tx.securityAuditLog.create({
        data: {
          actorAuthId: actor.authUserId ?? null,
          actorEmployeeId: actor.employeeId,
          eventType: "REFUND_REQUEST_CREATED",
          targetEntityType: "RefundRequest",
          targetEntityId: created.id.toString(),
          newValues: {
            refundNumber,
            status: initialStatus,
            totalAmount: calcResult.totalAmount,
            policyOverrideApplied: policyEval.appliedOverride,
          },
          reason:
            input.overrideReason ??
            input.policyOverrideReason ??
            input.notes ??
            null,
        },
      });

      return created.id;
    });

    const full = await prisma.refundRequest.findUniqueOrThrow({
      where: { id: createdId },
      include: REFUND_DETAIL_INCLUDE,
    });

    return mapRefundToDto(full);
  }

  /**
   * Updates editable DRAFT notes/reason metadata prior to submission.
   */
  async updateDraftRefund(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: UpdateDraftRefundInput,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId);
    const existing = await prisma.refundRequest.findFirst({
      where: { id, companyId: actor.companyId },
    });
    if (!existing) {
      throw new RefundNotFoundError(
        `Refund request ${refundId.toString()} not found`,
      );
    }

    await refundAuthorizationService.assertPermission(
      actor,
      "refunds.request.edit_draft",
      {
        branchId: existing.branchId,
      },
    );
    await refundAuthorizationService.assertBranchAccess(
      actor,
      existing.branchId,
    );

    if (existing.status !== "DRAFT") {
      throw new RefundConflictError(
        `Cannot edit refund ${existing.refundNumber}: status is ${existing.status}, expected DRAFT`,
      );
    }

    const updated = await prisma.refundRequest.update({
      where: { id },
      data: {
        ...(input.reasonId !== undefined
          ? { reasonId: input.reasonId ? BigInt(input.reasonId) : null }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.hasPolicyOverride !== undefined
          ? { policyOverrideApplied: input.hasPolicyOverride }
          : {}),
        ...(input.overrideReason !== undefined
          ? { policyOverrideReason: input.overrideReason }
          : {}),
      },
      include: REFUND_DETAIL_INCLUDE,
    });

    return mapRefundToDto(updated);
  }

  /**
   * Submits a DRAFT refund request, evaluating approval requirements and emitting outbox notifications.
   */
  async submitRefundRequest(
    actor: RefundActorContext,
    refundId: string | bigint,
    input?: SubmitRefundInput,
    options?: { requireAssignedApprovers?: boolean },
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId);

    await prisma.$transaction(async (tx) => {
      const existing = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: {
          items: true,
          reason: true,
          salesInvoice: { select: { invoiceDate: true, salesChannelId: true } },
        },
      });
      if (!existing) {
        throw new RefundNotFoundError(
          `Refund request ${refundId.toString()} not found`,
        );
      }

      if (
        options?.requireAssignedApprovers &&
        (!existing.reason || !existing.reason.isActive)
      ) {
        throw new RefundValidationError(
          "A valid active refund reason is required before submitting a draft refund.",
        );
      }

      await refundAuthorizationService.assertPermission(
        actor,
        "refunds.request.submit",
        {
          branchId: existing.branchId,
        },
      );
      await refundAuthorizationService.assertBranchAccess(
        actor,
        existing.branchId,
      );

      assertWorkflowTransition(existing.status, "REQUESTED");

      const policyEval = await refundPolicyService.evaluatePolicy(
        {
          companyId: actor.companyId,
          branchId: existing.branchId,
          salesChannelId: existing.salesChannelId,
          refundType: existing.refundType,
          invoiceDate: existing.salesInvoice?.invoiceDate ?? null,
          requestedTotalAmount: existing.totalAmount.toString(),
          isWithoutInvoice: existing.isWithoutInvoice,
          isWithoutReturn: existing.refundType === "REFUND_WITHOUT_RETURN",
          reasonRequiresApproval: existing.reason?.requiresApproval ?? false,
          reasonRequiresPhysicalReturn:
            existing.reason?.requiresPhysicalReturn ?? true,
          reasonRequiresInspection: existing.reason?.requiresInspection ?? true,
          hasPolicyOverride: existing.policyOverrideApplied,
          overrideReason: existing.policyOverrideReason,
          actor,
        },
        tx,
      );

      const nextStatus: RefundStatus = policyEval.requiresApproval
        ? "PENDING_APPROVAL"
        : "APPROVED";

      let assignedApproverMap = new Map<number, bigint>();
      if (nextStatus === "PENDING_APPROVAL") {
        const levels = Math.max(1, policyEval.approvalLevelsRequired);
        const shouldValidateApprovers =
          Boolean(options?.requireAssignedApprovers) ||
          Boolean(
            input?.assignedApprovers && input.assignedApprovers.length > 0,
          );

        if (shouldValidateApprovers) {
          assignedApproverMap =
            await refundAuthorizationService.validateAssignedApprovers(
              actor,
              {
                branchId: existing.branchId,
                totalAmount: existing.totalAmount.toString(),
                refundType: existing.refundType,
                isWithoutInvoice: existing.isWithoutInvoice,
                hasPolicyOverride: existing.policyOverrideApplied,
                approvalLevelsRequired: levels,
              },
              input?.assignedApprovers,
              Boolean(options?.requireAssignedApprovers),
            );
        }
      }

      await tx.refundRequest.update({
        where: { id },
        data: {
          status: nextStatus,
          submittedAt: new Date(),
          ...(nextStatus === "APPROVED"
            ? { approvedAmount: existing.totalAmount, approvedAt: new Date() }
            : {}),
        },
      });

      if (nextStatus === "PENDING_APPROVAL") {
        const levels = Math.max(1, policyEval.approvalLevelsRequired);
        for (let lvl = 1; lvl <= levels; lvl++) {
          await tx.refundApproval.create({
            data: {
              refundId: id,
              approvalLevel: lvl,
              policyRuleId: policyEval.policyRuleId,
              requestedBy: existing.createdBy,
              assignedApproverId: assignedApproverMap.get(lvl) ?? null,
              decision: "PENDING",
            },
          });
        }
      }

      await recordRefundStatusHistory(tx, {
        refundId: id,
        previousStatus: existing.status,
        newStatus: nextStatus,
        changedBy: actor.employeeId,
        changeReason: "Submitted refund request",
      });

      const level1AssignedApproverId = assignedApproverMap.get(1) ?? null;

      await tx.eventOutbox.create({
        data: {
          eventType:
            nextStatus === "PENDING_APPROVAL"
              ? "refund.approval_required"
              : "refund.approved",
          aggregateType: "RefundRequest",
          aggregateId: id.toString(),
          payload: {
            companyId: actor.companyId.toString(),
            branchId: existing.branchId.toString(),
            refundId: id.toString(),
            refundNumber: existing.refundNumber,
            refundType: existing.refundType,
            refundSource: existing.refundSource,
            status: nextStatus,
            paymentStatus: existing.paymentStatus,
            inventoryStatus: existing.inventoryStatus,
            totalAmount: existing.totalAmount.toString(),
            currencyId: existing.currencyId,
            actorEmployeeId: actor.employeeId.toString(),
            ...(nextStatus === "PENDING_APPROVAL"
              ? {
                  approvalLevel: 1,
                  requestedBy: existing.createdBy.toString(),
                  policyRuleId: policyEval.policyRuleId,
                  ...(level1AssignedApproverId
                    ? {
                        assignedApproverId: level1AssignedApproverId.toString(),
                      }
                    : {}),
                }
              : {}),
          },
        },
      });
    });

    return this.getRefundById(actor, id);
  }

  /**
   * Cancels a non-completed refund request and releases reserved `returned_quantity` on invoice lines.
   */
  async cancelRefundRequest(
    actor: RefundActorContext,
    refundId: string | bigint,
    reason: string,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId);

    await prisma.$transaction(async (tx) => {
      const existing = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: { items: true },
      });
      if (!existing) {
        throw new RefundNotFoundError(
          `Refund request ${refundId.toString()} not found`,
        );
      }

      await refundAuthorizationService.assertPermission(
        actor,
        "refunds.request.cancel",
        {
          branchId: existing.branchId,
        },
      );
      await refundAuthorizationService.assertBranchAccess(
        actor,
        existing.branchId,
      );

      if (existing.status === "COMPLETED" || existing.status === "CLOSED") {
        throw new RefundConflictError(
          "Cannot cancel a completed refund; use reversal instead",
        );
      }
      if (
        existing.paymentStatus === "REFUNDED" ||
        existing.paymentStatus === "PARTIALLY_REFUNDED"
      ) {
        throw new RefundConflictError(
          "Cannot cancel a refund that already has settled payouts",
        );
      }

      assertWorkflowTransition(existing.status, "CANCELLED");

      // Release reserved returned_quantity on sales_invoice_lines (linked SalesReturn refunds manage this in syncLinkedSalesReturnInTx)
      if (
        existing.salesInvoiceId &&
        !existing.isWithoutInvoice &&
        !isLinkedToSalesReturn(existing)
      ) {
        await tx.$queryRaw`
          SELECT id FROM public.sales_invoice_lines
          WHERE sales_invoice_id = ${existing.salesInvoiceId}
          FOR UPDATE
        `;
        for (const item of existing.items) {
          if (item.salesItemId) {
            await tx.salesInvoiceLine.update({
              where: { id: item.salesItemId },
              data: {
                returnedQuantity: {
                  decrement: item.quantity,
                },
              },
            });
          }
        }
      }

      await tx.refundRequest.update({
        where: { id },
        data: {
          status: "CANCELLED",
          paymentStatus: "CANCELLED",
          cancelledAt: new Date(),
        },
      });

      await syncLinkedSalesReturnInTx(tx, {
        refundId: id,
        actorEmployeeId: actor.employeeId,
        reason,
      });

      await recordRefundStatusHistory(tx, {
        refundId: id,
        previousStatus: existing.status,
        newStatus: "CANCELLED",
        changedBy: actor.employeeId,
        changeReason: reason,
      });

      await tx.eventOutbox.create({
        data: {
          eventType: "refund.cancelled",
          aggregateType: "RefundRequest",
          aggregateId: id.toString(),
          payload: {
            companyId: actor.companyId.toString(),
            branchId: existing.branchId.toString(),
            refundId: id.toString(),
            refundNumber: existing.refundNumber,
            refundType: existing.refundType,
            refundSource: existing.refundSource,
            status: "CANCELLED",
            paymentStatus: "CANCELLED",
            inventoryStatus: existing.inventoryStatus,
            totalAmount: existing.totalAmount.toString(),
            currencyId: existing.currencyId,
            actorEmployeeId: actor.employeeId.toString(),
            reason,
          },
        },
      });

      await tx.securityAuditLog.create({
        data: {
          actorAuthId: actor.authUserId ?? null,
          actorEmployeeId: actor.employeeId,
          eventType: "REFUND_REQUEST_CANCELLED",
          targetEntityType: "RefundRequest",
          targetEntityId: id.toString(),
          oldValues: { status: existing.status },
          newValues: { status: "CANCELLED" },
          reason,
        },
      });
    });

    return this.getRefundById(actor, id);
  }

  /**
   * Executes an approved EXCHANGE refund (T058):
   *   1. Creates/links a SalesReturn if needed
   *   2. Creates & posts a separate replacement SalesInvoice (atomically deducting replacement stock)
   *   3. Computes netDifference = replacementTotal - approvedRefundCredit and links SalesExchange
   *   4. Allocates credit / records net difference settlement and updates workflow status
   */
  async executeExchangeRefund(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: ExecuteExchangeInput,
  ): Promise<
    RefundRequestDTO & {
      netDifference: string;
      replacementInvoiceNumber: string;
    }
  > {
    const id = BigInt(refundId);
    let netDifferenceStr = "0.0000";
    let replacementInvoiceNumber = "";

    await prisma.$transaction(async (tx) => {
      const request = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: {
          items: true,
          salesInvoice: true,
          exchange: { include: { replacementInvoice: true } },
        },
      });
      if (!request) {
        throw new RefundNotFoundError(
          `Refund request ${refundId.toString()} not found`,
        );
      }

      await refundAuthorizationService.assertBranchAccess(
        actor,
        request.branchId,
      );
      await refundAuthorizationService.assertPermission(
        actor,
        "refunds.payment.process",
        {
          branchId: request.branchId,
        },
      );

      if (request.refundType !== "EXCHANGE") {
        throw new RefundConflictError(
          `Refund ${request.refundNumber} has type ${request.refundType}; only EXCHANGE supports exchange execution`,
        );
      }

      // Idempotency check
      const existingByKey = await tx.salesExchange.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { replacementInvoice: true },
      });
      if (existingByKey || request.exchangeId) {
        const ex = existingByKey ?? request.exchange!;
        netDifferenceStr = new Decimal(ex.netDifference.toString()).toFixed(4);
        replacementInvoiceNumber = ex.replacementInvoice?.invoiceNumber ?? "";
        return;
      }

      const executableStatuses: RefundStatus[] = [
        "APPROVED",
        "RECEIVED",
        "INSPECTED",
        "PROCESSING",
        "PARTIALLY_COMPLETED",
      ];
      if (!executableStatuses.includes(request.status)) {
        throw new RefundConflictError(
          `Refund ${request.refundNumber} in status ${request.status} cannot execute exchange`,
        );
      }

      if (!request.salesInvoiceId || !request.salesInvoice) {
        throw new RefundConflictError(
          `Exchange refund ${request.refundNumber} requires an original salesInvoiceId`,
        );
      }

      let customerId = request.customerId ?? request.salesInvoice.customerId;
      if (!customerId) {
        const fallbackCustomer = await tx.customer.findFirst({
          where: { companyId: actor.companyId, isActive: true },
          select: { id: true },
        });
        if (!fallbackCustomer) {
          throw new RefundConflictError(
            "Product exchange requires a customer record on the invoice or company",
          );
        }
        customerId = fallbackCustomer.id;
      }

      // Ensure linked SalesReturn exists for SalesExchange FK
      let salesReturnId = request.salesReturnId;
      if (!salesReturnId) {
        const seq = await documentSequenceService.generateDocumentNumber(
          {
            companyId: actor.companyId.toString(),
            branchId: request.branchId.toString(),
            documentType: "SALES_RETURN",
          },
          tx,
        );
        const sr = await tx.salesReturn.create({
          data: {
            companyId: actor.companyId,
            branchId: request.branchId,
            originalSalesInvoiceId: request.salesInvoiceId,
            customerId: request.customerId,
            returnNumber: seq.documentNumber,
            returnDate: new Date(),
            status: "POSTED",
            salesChannelId: request.salesChannelId,
            totalRefundAmount: request.totalAmount,
            promotionClawbackTotal: request.promotionClawbackAmount,
            isRefunded: true,
            idempotencyKey: `SR-EX-${request.refundNumber}-${input.idempotencyKey}`,
            createdByEmployeeId: request.createdBy,
            approvedByEmployeeId: request.approvedBy ?? actor.employeeId,
            approvedAt: new Date(),
          },
        });
        salesReturnId = sr.id;
      }

      // Resolve unit prices for replacement items
      const replacementItemsResolved: Array<{
        inventoryItemId: string;
        warehouseId: string;
        quantity: string;
        unitOfMeasureId: string;
        unitPrice: string;
        discountAmount: string;
        taxAmount: string;
        batchId: string | null;
      }> = [];

      for (const item of input.replacementItems) {
        let resolvedPrice = item.unitPrice;
        if (!resolvedPrice) {
          const invItem = await tx.inventoryItem.findFirstOrThrow({
            where: {
              id: BigInt(item.inventoryItemId),
              companyId: actor.companyId,
            },
            select: {
              productVariantId: true,
              productVariant: { select: { productId: true } },
            },
          });
          const activePrice = await tx.priceListItem.findFirst({
            where: {
              isActive: true,
              OR: [
                { productVariantId: invItem.productVariantId },
                {
                  productId: invItem.productVariant.productId,
                  productVariantId: null,
                },
              ],
            },
            orderBy: { id: "desc" },
          });
          resolvedPrice = activePrice
            ? new Decimal(activePrice.unitPrice.toString()).toFixed(4)
            : request.items[0]?.unitPrice
              ? new Decimal(request.items[0].unitPrice.toString()).toFixed(4)
              : "0.0000";
        }
        replacementItemsResolved.push({
          inventoryItemId: item.inventoryItemId,
          warehouseId: input.replacementWarehouseId,
          quantity: item.quantity,
          unitOfMeasureId: item.unitOfMeasureId,
          unitPrice: resolvedPrice,
          discountAmount: "0.0000",
          taxAmount: "0.0000",
          batchId: item.batchId ?? null,
        });
      }

      // Create and Post separate replacement SalesInvoice (atomically deducts replacement stock)
      const replacementInvDto =
        await salesInvoiceService.createAndPostSalesInvoice(
          {
            companyId: actor.companyId.toString(),
            customerId: customerId.toString(),
            branchId: request.branchId.toString(),
            warehouseId: input.replacementWarehouseId,
            currencyId: request.currencyId,
            exchangeRate: request.exchangeRate.toString(),
            items: replacementItemsResolved,
            notes: `Replacement Invoice for Refund Exchange ${request.refundNumber}`,
            idempotencyKey: `EX-RFD-INV-${input.idempotencyKey}`,
          },
          actor.employeeId.toString(),
          tx,
        );

      const replacementInvoiceId = BigInt(replacementInvDto.id);
      replacementInvoiceNumber = replacementInvDto.invoiceNumber;

      const returnCreditDec = new Decimal(
        Number(request.approvedAmount) > 0
          ? request.approvedAmount.toString()
          : request.totalAmount.toString(),
      );
      const replacementTotalDec = new Decimal(replacementInvDto.grandTotal);
      const netDiffDec = replacementTotalDec.minus(returnCreditDec);
      netDifferenceStr = netDiffDec.toFixed(4);

      const exchangeRow = await tx.salesExchange.create({
        data: {
          companyId: actor.companyId,
          salesReturnId,
          replacementInvoiceId,
          returnCreditAmount: returnCreditDec.toFixed(4),
          replacementTotalAmount: replacementTotalDec.toFixed(4),
          netDifference: netDiffDec.toFixed(4),
          idempotencyKey: input.idempotencyKey,
        },
      });

      // Apply credit allocation toward replacement invoice
      const appliedCredit = Decimal.min(returnCreditDec, replacementTotalDec);
      if (appliedCredit.gt(0)) {
        const creditPaySeq =
          await documentSequenceService.generateDocumentNumber(
            {
              companyId: actor.companyId.toString(),
              branchId: request.branchId.toString(),
              documentType: "CUSTOMER_PAYMENT",
            },
            tx,
          );
        const creditPayTx = await tx.paymentTransaction.create({
          data: {
            companyId: actor.companyId,
            branchId: request.branchId,
            paymentNumber: creditPaySeq.documentNumber,
            paymentType: "CUSTOMER_PAYMENT",
            paymentMethod: "STORE_CREDIT",
            customerId,
            amount: appliedCredit.toFixed(4),
            currencyId: request.currencyId,
            exchangeRate: request.exchangeRate,
            paymentReference: `EXCHANGE-OFFSET:${request.refundNumber}`,
            status: "COMPLETED",
            idempotencyKey: `EX-RFD-CR-${input.idempotencyKey}`,
            receivedByEmployeeId: actor.employeeId,
          },
        });
        await tx.paymentAllocation.create({
          data: {
            paymentTransactionId: creditPayTx.id,
            salesInvoiceId: replacementInvoiceId,
            allocatedAmount: appliedCredit.toFixed(4),
          },
        });
      }

      // Update replacement invoice payment status for settled credit
      const remainingOnReplacement = replacementTotalDec.minus(appliedCredit);
      if (remainingOnReplacement.lte(0)) {
        await tx.salesInvoice.update({
          where: { id: replacementInvoiceId },
          data: {
            paidAmount: replacementTotalDec.toFixed(4),
            outstandingAmount: "0.0000",
            paymentStatus: "PAID",
          },
        });
      } else {
        await tx.salesInvoice.update({
          where: { id: replacementInvoiceId },
          data: {
            paidAmount: appliedCredit.toFixed(4),
            outstandingAmount: remainingOnReplacement.toFixed(4),
            paymentStatus: appliedCredit.gt(0) ? "PARTIALLY_PAID" : "UNPAID",
          },
        });
      }

      const nextPaymentStatus = netDiffDec.lt(0)
        ? "PARTIALLY_REFUNDED"
        : "REFUNDED";
      const inventoryDone =
        !request.requiresPhysicalReturn ||
        request.inventoryStatus === "PROCESSED";
      const nextStatus: RefundStatus =
        nextPaymentStatus === "REFUNDED" && inventoryDone
          ? "COMPLETED"
          : "PROCESSING";

      await tx.refundRequest.update({
        where: { id },
        data: {
          salesReturnId,
          exchangeId: exchangeRow.id,
          replacementInvoiceId,
          paymentStatus: nextPaymentStatus,
          refundedAmount: appliedCredit.toFixed(4),
          status: nextStatus,
          ...(nextStatus === "COMPLETED" ? { completedAt: new Date() } : {}),
        },
      });

      await syncLinkedSalesReturnInTx(tx, {
        refundId: id,
        actorEmployeeId: actor.employeeId,
        reason: "Exchange executed in Refunds module",
      });

      await recordRefundStatusHistory(tx, {
        refundId: id,
        previousStatus: request.status,
        newStatus: nextStatus,
        changedBy: actor.employeeId,
        changeReason: `Executed product exchange -> replacement invoice ${replacementInvoiceNumber}`,
        metadata: {
          exchangeId: exchangeRow.id.toString(),
          replacementInvoiceId: replacementInvoiceId.toString(),
          netDifference: netDifferenceStr,
        },
      });

      await tx.eventOutbox.create({
        data: {
          eventType:
            nextStatus === "COMPLETED"
              ? "refund.completed"
              : "refund.exchange_completed",
          aggregateType: "RefundRequest",
          aggregateId: id.toString(),
          payload: {
            companyId: actor.companyId.toString(),
            branchId: request.branchId.toString(),
            refundId: id.toString(),
            refundNumber: request.refundNumber,
            refundType: request.refundType,
            refundSource: request.refundSource,
            status: nextStatus,
            paymentStatus: nextPaymentStatus,
            inventoryStatus: request.inventoryStatus,
            totalAmount: request.totalAmount.toString(),
            currencyId: request.currencyId,
            actorEmployeeId: actor.employeeId.toString(),
            replacementInvoiceId: replacementInvoiceId.toString(),
            replacementInvoiceNumber,
            netDifference: netDifferenceStr,
          },
        },
      });
    });

    const dto = await this.getRefundById(actor, id);
    return {
      ...dto,
      netDifference: netDifferenceStr,
      replacementInvoiceNumber,
    };
  }

  /**
   * Executes an approved ORDER_CANCELLATION refund (T058):
   * transitions any active linked SalesOrder to CANCELLED and marks physical return skipped.
   */
  async executeOrderCancellationRefund(
    actor: RefundActorContext,
    refundId: string | bigint,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId);

    await prisma.$transaction(async (tx) => {
      const request = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: { salesOrder: true },
      });
      if (!request) {
        throw new RefundNotFoundError(
          `Refund request ${refundId.toString()} not found`,
        );
      }

      await refundAuthorizationService.assertBranchAccess(
        actor,
        request.branchId,
      );
      await refundAuthorizationService.assertPermission(
        actor,
        "refunds.request.create",
        {
          branchId: request.branchId,
        },
      );

      if (request.refundType !== "ORDER_CANCELLATION") {
        throw new RefundConflictError(
          `Refund ${request.refundNumber} is ${request.refundType}, not ORDER_CANCELLATION`,
        );
      }

      if (
        request.salesOrderId &&
        request.salesOrder &&
        request.salesOrder.status !== "CANCELLED" &&
        request.salesOrder.status !== "COMPLETED"
      ) {
        await tx.salesOrder.update({
          where: { id: request.salesOrderId },
          data: { status: "CANCELLED" },
        });
        await tx.securityAuditLog.create({
          data: {
            actorAuthId: actor.authUserId ?? null,
            actorEmployeeId: actor.employeeId,
            eventType: "SALES_ORDER_CANCELLED_BY_REFUND",
            targetEntityType: "SalesOrder",
            targetEntityId: request.salesOrderId.toString(),
            oldValues: { status: request.salesOrder.status },
            newValues: { status: "CANCELLED" },
            reason: `Order cancellation refund ${request.refundNumber}`,
          },
        });
      }

      await tx.refundRequest.update({
        where: { id },
        data: {
          requiresPhysicalReturn: false,
          requiresInspection: false,
          inventoryStatus: "PROCESSED",
        },
      });
    });

    return this.getRefundById(actor, id);
  }

  /**
   * Compensating reversal for a COMPLETED/CLOSED refund (T059).
   * Strictly gated by `refunds.exception.reverse_completed`.
   * Posts compensating CUSTOMER_PAYMENT ledger rows, restores `returnedQuantity` on invoice lines,
   * and records audit + status history + `refund.reversed` outbox event.
   */
  async performCompletedRefundReversal(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: { reason: string; idempotencyKey: string },
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId);
    const seqService = new DocumentSequenceService();

    await prisma.$transaction(async (tx) => {
      const request = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: {
          items: true,
          payments: { where: { status: "REFUNDED" } },
        },
      });
      if (!request) {
        throw new RefundNotFoundError(
          `Refund request ${refundId.toString()} not found`,
        );
      }

      await refundAuthorizationService.assertBranchAccess(
        actor,
        request.branchId,
      );
      await refundAuthorizationService.assertPermission(
        actor,
        "refunds.exception.reverse_completed",
        { branchId: request.branchId },
      );

      const existingAudit = await tx.securityAuditLog.findFirst({
        where: {
          targetEntityType: "RefundRequest",
          targetEntityId: id.toString(),
          eventType: "REFUND_COMPLETED_REVERSED",
        },
      });
      if (existingAudit && request.status === "CANCELLED") {
        return;
      }

      if (request.status !== "COMPLETED" && request.status !== "CLOSED") {
        throw new RefundConflictError(
          `Only COMPLETED or CLOSED refunds can be reversed (current: ${request.status})`,
        );
      }

      // Compensate settled refund payments with reversing CUSTOMER_PAYMENT transactions
      for (const pay of request.payments) {
        const payNum = await seqService.nextNumber(
          {
            companyId: actor.companyId,
            branchId: request.branchId,
            documentType: "PAYMENT",
          },
          tx,
        );
        await tx.paymentTransaction.create({
          data: {
            companyId: actor.companyId,
            branchId: request.branchId,
            paymentNumber: payNum,
            paymentType: "CUSTOMER_PAYMENT",
            paymentMethod: pay.paymentMethod,
            salesChannelId: request.salesChannelId,
            customerId: request.customerId,
            amount: pay.amount,
            currencyId: pay.currencyId,
            exchangeRate: request.exchangeRate,
            paymentReference: `REV-${request.refundNumber}-${pay.id.toString()}`,
            status: "COMPLETED",
            idempotencyKey: `REV-PAY-${input.idempotencyKey}-${pay.id.toString()}`,
            reversedPaymentId: pay.paymentTransactionId,
            receivedByEmployeeId: actor.employeeId,
          },
        });
      }

      // Restore returnedQuantity on original sales_invoice_lines (linked SalesReturn refunds manage this in syncLinkedSalesReturnInTx)
      if (
        request.salesInvoiceId &&
        !request.isWithoutInvoice &&
        !isLinkedToSalesReturn(request)
      ) {
        await tx.$queryRaw`
          SELECT id FROM public.sales_invoice_lines
          WHERE sales_invoice_id = ${request.salesInvoiceId}
          FOR UPDATE
        `;
        for (const item of request.items) {
          if (item.salesItemId) {
            await tx.salesInvoiceLine.update({
              where: { id: item.salesItemId },
              data: {
                returnedQuantity: {
                  decrement: item.quantity,
                },
              },
            });
          }
        }
      }

      await tx.refundRequest.update({
        where: { id },
        data: {
          status: "CANCELLED",
          paymentStatus: "CANCELLED",
          cancelledAt: new Date(),
        },
      });

      await syncLinkedSalesReturnInTx(tx, {
        refundId: id,
        actorEmployeeId: actor.employeeId,
        reason: input.reason,
      });

      await recordRefundStatusHistory(tx, {
        refundId: id,
        previousStatus: request.status,
        newStatus: "CANCELLED",
        changedBy: actor.employeeId,
        changeReason: `Completed refund reversal: ${input.reason}`,
        metadata: { idempotencyKey: input.idempotencyKey },
      });

      await tx.securityAuditLog.create({
        data: {
          actorAuthId: actor.authUserId ?? null,
          actorEmployeeId: actor.employeeId,
          eventType: "REFUND_COMPLETED_REVERSED",
          targetEntityType: "RefundRequest",
          targetEntityId: id.toString(),
          oldValues: {
            status: request.status,
            refundedAmount: request.refundedAmount.toString(),
          },
          newValues: {
            status: "CANCELLED",
            idempotencyKey: input.idempotencyKey,
          },
          reason: input.reason,
        },
      });

      await tx.eventOutbox.create({
        data: {
          eventType: "refund.reversed",
          aggregateType: "RefundRequest",
          aggregateId: id.toString(),
          payload: {
            companyId: actor.companyId.toString(),
            branchId: request.branchId.toString(),
            refundId: id.toString(),
            refundNumber: request.refundNumber,
            refundType: request.refundType,
            refundSource: request.refundSource,
            status: "CANCELLED",
            paymentStatus: "CANCELLED",
            inventoryStatus: request.inventoryStatus,
            totalAmount: request.totalAmount.toString(),
            currencyId: request.currencyId,
            actorEmployeeId: actor.employeeId.toString(),
            reason: input.reason,
          },
        },
      });
    });

    return this.getRefundById(actor, id);
  }

  /**
   * Lists recent eligible non-cancelled sales invoices with remaining refundable lines
   * within the actor's branch scope for quick POS lookup.
   */
  async searchEligibleInvoices(
    actor: RefundActorContext,
    search?: string,
    limit = 20,
  ): Promise<EligibleInvoiceSummaryDTO[]> {
    const scope = await refundAuthorizationService.resolveScope(actor);
    const trimmed = search?.trim() ?? "";

    const where: Prisma.SalesInvoiceWhereInput = {
      companyId: actor.companyId,
      status: { not: "CANCELLED" },
      ...(scope.viewLevel !== "ALL" && scope.allowedBranchIds.length > 0
        ? { branchId: { in: scope.allowedBranchIds } }
        : {}),
      ...(trimmed
        ? {
            OR: [
              { invoiceNumber: { contains: trimmed, mode: "insensitive" } },
              {
                customer: { name: { contains: trimmed, mode: "insensitive" } },
              },
            ],
          }
        : {}),
    };

    const invoices = await prisma.salesInvoice.findMany({
      where,
      include: {
        branch: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true } },
        currency: { select: { code: true } },
        lines: { select: { quantity: true, returnedQuantity: true } },
      },
      orderBy: [{ invoiceDate: "desc" }, { id: "desc" }],
      take: limit * 2,
    });

    return invoices
      .map((inv) => {
        const remainingItemCount = inv.lines.filter((l) =>
          new Decimal(l.quantity.toString()).gt(
            new Decimal(l.returnedQuantity.toString()),
          ),
        ).length;
        return {
          id: inv.id.toString(),
          invoiceNumber: inv.invoiceNumber,
          invoiceDate: inv.invoiceDate.toISOString(),
          customerName: inv.customer?.name ?? null,
          branchId: inv.branchId.toString(),
          branchName: inv.branch?.name ?? null,
          grandTotal: new Decimal(inv.grandTotal.toString()).toFixed(2),
          currencyCode: inv.currency?.code ?? "EGP",
          remainingItemCount,
        };
      })
      .filter((inv) => inv.remainingItemCount > 0)
      .slice(0, limit);
  }

  /**
   * Returns active company branches (scoped to actor) and searchable inventory items
   * for Without-Invoice exception refunds.
   */
  async getRefundFormOptions(
    actor: RefundActorContext,
    productSearch?: string,
  ): Promise<RefundFormOptionsDTO> {
    const scope = await refundAuthorizationService.resolveScope(actor);
    const trimmed = productSearch?.trim() ?? "";

    const [branches, invItems] = await Promise.all([
      prisma.branch.findMany({
        where: {
          companyId: actor.companyId,
          isActive: true,
          ...(scope.viewLevel !== "ALL" && scope.allowedBranchIds.length > 0
            ? { id: { in: scope.allowedBranchIds } }
            : {}),
        },
        select: { id: true, branchCode: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.inventoryItem.findMany({
        where: {
          companyId: actor.companyId,
          isArchived: false,
          status: "ACTIVE",
          ...(trimmed
            ? {
                OR: [
                  { inventoryCode: { contains: trimmed, mode: "insensitive" } },
                  {
                    productVariant: {
                      OR: [
                        { sku: { contains: trimmed, mode: "insensitive" } },
                        {
                          variantName: {
                            contains: trimmed,
                            mode: "insensitive",
                          },
                        },
                        {
                          product: {
                            name: { contains: trimmed, mode: "insensitive" },
                          },
                        },
                        {
                          product: {
                            primarySku: {
                              contains: trimmed,
                              mode: "insensitive",
                            },
                          },
                        },
                      ],
                    },
                  },
                ],
              }
            : {}),
        },
        include: {
          stockUom: { select: { id: true, name: true } },
          productVariant: {
            include: {
              product: { select: { id: true, name: true, primarySku: true } },
              priceListItems: {
                where: { isActive: true },
                orderBy: { updatedAt: "desc" },
                take: 1,
                select: { unitPrice: true },
              },
            },
          },
        },
        orderBy: { id: "asc" },
        take: 50,
      }),
    ]);

    return {
      branches: branches.map((b) => ({
        id: b.id.toString(),
        code: b.branchCode,
        name: b.name,
      })),
      inventoryItems: invItems.map((ii) => ({
        inventoryItemId: ii.id.toString(),
        productId: ii.productVariant.product.id.toString(),
        variantId: ii.productVariantId.toString(),
        productName:
          ii.productVariant.variantName &&
          ii.productVariant.variantName !== ii.productVariant.product.name
            ? `${ii.productVariant.product.name} — ${ii.productVariant.variantName}`
            : ii.productVariant.product.name,
        sku: ii.productVariant.sku ?? ii.productVariant.product.primarySku,
        defaultUnitId: ii.stockUomId.toString(),
        defaultUnitName: ii.stockUom.name,
        defaultPrice: ii.productVariant.priceListItems[0]?.unitPrice
          ? new Decimal(
              ii.productVariant.priceListItems[0].unitPrice.toString(),
            ).toFixed(2)
          : "0.00",
      })),
    };
  }

  /**
   * Computes non-mutating financial breakdown and live policy evaluation for /refunds/new preview.
   */
  async previewRefundEvaluation(
    actor: RefundActorContext,
    input: PreviewRefundEvaluationInput,
  ): Promise<RefundPreviewEvaluationDTO> {
    const branchId = BigInt(input.branchId);
    await refundAuthorizationService.assertBranchAccess(actor, branchId);

    const reason = input.reasonId
      ? await prisma.refundReason.findFirst({
          where: {
            id: BigInt(input.reasonId),
            companyId: actor.companyId,
            isActive: true,
          },
        })
      : null;

    let invoiceDate: Date | null = null;
    let salesChannelId: string | null = input.salesChannelId ?? null;
    let categoryIds: bigint[] = [];

    let calculation = {
      subtotal: "0.0000",
      discountAmount: "0.0000",
      promotionClawbackAmount: "0.0000",
      taxAmount: "0.0000",
      totalAmount: "0.0000",
    };

    const activeItems = input.items.filter((it) => Number(it.quantity) > 0);

    if (input.salesInvoiceId && !input.isWithoutInvoice) {
      const invoice = await prisma.salesInvoice.findFirst({
        where: { id: BigInt(input.salesInvoiceId), companyId: actor.companyId },
        include: {
          lines: {
            include: {
              inventoryItem: {
                include: {
                  productVariant: {
                    include: {
                      product: { select: { id: true, categoryId: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (invoice) {
        invoiceDate = invoice.invoiceDate;
        salesChannelId = invoice.salesChannelId ?? salesChannelId;
        categoryIds = invoice.lines
          .map((l) => l.inventoryItem.productVariant.product.categoryId)
          .filter((cid): cid is bigint => cid !== null);

        if (activeItems.length > 0) {
          const calc = await prisma.$transaction(async (tx) =>
            refundCalculationService.calculateInvoiceRefund(tx, {
              companyId: actor.companyId,
              salesInvoiceId: invoice.id,
              invoiceSubtotal: invoice.subtotal,
              invoiceHeaderDiscountAmount: invoice.discountAmount,
              invoiceGrandTotal: invoice.grandTotal,
              invoiceLines: invoice.lines.map((l) => ({
                id: l.id,
                productId: l.inventoryItem.productVariant.product.id,
                variantId: l.inventoryItem.productVariantId,
                inventoryItemId: l.inventoryItemId,
                unitId: l.unitOfMeasureId,
                quantity: l.quantity.toString(),
                returnedQuantity: l.returnedQuantity.toString(),
                unitPrice: l.unitPrice.toString(),
                discountAmount: l.discountAmount.toString(),
                taxAmount: l.taxAmount.toString(),
                lineTotal: l.lineTotal.toString(),
              })),
              requestedLines: activeItems.map((it) => ({
                salesItemId: it.salesItemId ? BigInt(it.salesItemId) : null,
                productId: BigInt(it.productId),
                variantId: it.variantId ? BigInt(it.variantId) : null,
                inventoryItemId: BigInt(it.inventoryItemId),
                unitId: BigInt(it.unitId),
                quantity: it.quantity,
              })),
            }),
          );
          calculation = {
            subtotal: calc.subtotal,
            discountAmount: calc.discountAmount,
            promotionClawbackAmount: calc.promotionClawbackAmount,
            taxAmount: calc.taxAmount,
            totalAmount: calc.totalAmount,
          };
        }
      }
    } else if (activeItems.length > 0) {
      const calc = refundCalculationService.calculateManualLines(
        activeItems.map((it) => ({
          productId: BigInt(it.productId),
          variantId: it.variantId ? BigInt(it.variantId) : null,
          inventoryItemId: BigInt(it.inventoryItemId),
          unitId: BigInt(it.unitId),
          quantity: it.quantity,
          manualUnitPrice: it.manualUnitPrice ?? "0.0000",
          manualDiscountAmount: "0.0000",
          manualTaxAmount: "0.0000",
        })),
      );
      calculation = {
        subtotal: calc.subtotal,
        discountAmount: calc.discountAmount,
        promotionClawbackAmount: calc.promotionClawbackAmount,
        taxAmount: calc.taxAmount,
        totalAmount: calc.totalAmount,
      };
    }

    const policy = await refundPolicyService.evaluatePolicyPreview({
      companyId: actor.companyId,
      branchId,
      salesChannelId,
      productCategoryIds: categoryIds,
      refundType: input.refundType as RefundType,
      invoiceDate,
      requestedTotalAmount: calculation.totalAmount,
      isWithoutInvoice: Boolean(input.isWithoutInvoice),
      isWithoutReturn: input.refundType === "REFUND_WITHOUT_RETURN",
      reasonRequiresApproval: reason?.requiresApproval ?? false,
      reasonRequiresPhysicalReturn: reason?.requiresPhysicalReturn ?? true,
      reasonRequiresInspection: reason?.requiresInspection ?? true,
      hasPolicyOverride: Boolean(input.hasPolicyOverride),
      overrideReason: input.overrideReason ?? null,
    });

    return {
      calculation,
      policy: {
        policyRuleId: policy.policyRuleId,
        requiresApproval: policy.requiresApproval,
        approvalLevelsRequired: policy.approvalLevelsRequired,
        requiresPhysicalReturn: policy.requiresPhysicalReturn,
        requiresInspection: policy.requiresInspection,
        withinReturnWindow: policy.withinReturnWindow,
        daysSinceInvoice: policy.daysSinceInvoice,
        maxReturnDays: policy.maxReturnDays,
        maxAmountWithoutApproval: policy.maxAmountWithoutApproval,
        reasonsRequiringApproval: policy.reasonsRequiringApproval,
        violations: policy.violations,
      },
      reason: reason
        ? {
            id: reason.id.toString(),
            companyId: reason.companyId.toString(),
            code: reason.code,
            nameEn: reason.nameEn,
            nameAr: reason.nameAr,
            description: reason.description,
            requiresApproval: reason.requiresApproval,
            requiresPhysicalReturn: reason.requiresPhysicalReturn,
            requiresInspection: reason.requiresInspection,
            isActive: reason.isActive,
            sortOrder: reason.sortOrder,
          }
        : null,
    };
  }
}

export const refundService = new RefundService();
