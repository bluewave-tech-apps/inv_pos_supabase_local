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
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service';
import { salesPolicyService } from './sales-policy.service';
import { salesApprovalService } from './sales-approval.service';
import { salesAuditService } from './sales-audit.service';
import { salesAuthService } from './sales-auth.service';
import { salesCreditService } from './sales-credit.service';
import { salesStockAvailabilityService } from './sales-stock-availability.service';
import {
  UpdateSalesOrderRequestSchema,
  type UpdateSalesOrderRequest,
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

    let branch: Awaited<ReturnType<typeof prisma.branch.findUniqueOrThrow<{
      where: { id: bigint };
      include: { company: true };
    }>>> | null = null;

    if (validated.branchId) {
      branch = await prisma.branch.findUniqueOrThrow({
        where: { id: BigInt(validated.branchId) },
        include: { company: true },
      });
      if (validated.companyId && branch.companyId !== BigInt(validated.companyId)) {
        throw new Error(`Branch #${validated.branchId} does not belong to the active company.`);
      }
    } else {
      const firstLineWhId = validated.lines[0]?.warehouseId;
      if (firstLineWhId) {
        const firstWarehouse = await prisma.warehouse.findUnique({
          where: { id: BigInt(firstLineWhId) },
          include: { branch: { include: { company: true } } },
        });
        if (firstWarehouse?.branch) {
          if (
            !validated.companyId ||
            firstWarehouse.branch.companyId === BigInt(validated.companyId)
          ) {
            branch = firstWarehouse.branch;
          }
        }
      }

      if (!branch && actorEmployeeId) {
        const emp = await prisma.employee.findUnique({
          where: { id: BigInt(actorEmployeeId) },
          include: { primaryBranch: { include: { company: true } } },
        });
        if (emp?.primaryBranch) {
          if (!validated.companyId || emp.primaryBranch.companyId === BigInt(validated.companyId)) {
            branch = emp.primaryBranch;
          }
        }
      }

      if (!branch && validated.companyId) {
        branch = await prisma.branch.findFirst({
          where: { companyId: BigInt(validated.companyId), isActive: true },
          include: { company: true },
          orderBy: { id: 'asc' },
        });
      }

      if (!branch) {
        throw new Error(
          'Unable to resolve a Branch for this sales order. Please select a Branch or valid Fulfillment Warehouse.'
        );
      }
    }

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

    const effectivePolicy = await salesPolicyService.resolveEffectivePolicy({
      companyId,
      salesChannelId: validated.salesChannelId ?? null,
      salesTypeId: validated.salesTypeId ?? null,
      salesTypeCode: validated.salesTypeCode ?? null,
    });

    if (validated.enforceStockAvailability !== false) {
      const stockValidation = await salesStockAvailabilityService.validateLinesStockAvailability({
        companyId,
        lines: validated.lines.map((l) => ({
          inventoryItemId: l.inventoryItemId,
          warehouseId: l.warehouseId,
          orderedQuantity: l.orderedQuantity,
        })),
        effectivePolicy,
      });

      if (!stockValidation.isAllValid) {
        const details = stockValidation.blockedViolations
          .map(
            (v) =>
              `${v.sku} (${v.itemName}) at ${v.warehouseName}: requested ${v.requestedQuantity} ${v.uomCode}, available ${v.quantityAvailable} ${v.uomCode} (shortage ${v.shortageQuantity})`
          )
          .join('; ');
        throw new Error(`Insufficient available stock: ${details}`);
      }
    }

    const invRecords = await prisma.inventoryItem.findMany({
      where: {
        id: { in: validated.lines.map((l) => BigInt(l.inventoryItemId)) },
        companyId,
      },
      include: { productVariant: { include: { product: true } } },
    });
    const invMap = new Map(invRecords.map((r) => [r.id.toString(), r]));

    // Server-side catalog pricing fallback for lines without explicit price or marked resolvePriceFromCatalog
    const resolvedInputLines = await Promise.all(
      validated.lines.map(async (l) => {
        const rec = invMap.get(l.inventoryItemId);
        if (l.unitPrice !== undefined && !l.resolvePriceFromCatalog) {
          return { ...l, unitPrice: l.unitPrice };
        }
        if (!rec?.productVariant?.productId) {
          return { ...l, unitPrice: l.unitPrice ?? '0.0000' };
        }
        try {
          const priceRes = await PricingResolutionService.resolvePrice({
            companyId: companyId.toString(),
            productId: rec.productVariant.productId.toString(),
            variantId: rec.productVariantId?.toString(),
            unitOfMeasureId: String(l.salesUnitId ?? rec.stockUomId),
            quantity: String(l.orderedQuantity),
            customerId: customerId.toString(),
            branchId: branch.id.toString(),
            salesChannelId: validated.salesChannelId ?? undefined,
          });
          if (priceRes.status === 'RESOLVED' || priceRes.finalUnitPrice) {
            return {
              ...l,
              unitPrice: priceRes.finalUnitPrice,
              basePrice: priceRes.baseUnitPrice,
              priceListId: priceRes.priceListId ?? l.priceListId ?? null,
              priceListVersionId: priceRes.versionId ?? l.priceListVersionId ?? null,
              pricingSnapshot: l.pricingSnapshot ?? { ...priceRes },
            };
          }
        } catch {
          // Fallback to provided or zero if catalog lookup not configured for test item
        }
        return { ...l, unitPrice: l.unitPrice ?? '0.0000' };
      })
    );

    let promoCalcResult: PromotionCalculationResult | null = null;
    if (validated.applyPromotions !== false) {
      promoCalcResult = await promotionCalculationService.calculate({
        companyId: companyId.toString(),
        branchId: branch.id.toString(),
        warehouseId: resolvedInputLines[0]?.warehouseId ?? null,
        channel: validated.channel ?? 'B2B_WHOLESALE',
        salesChannelId: validated.salesChannelId ?? null,
        salesChannelCode: validated.channel ?? null,
        customerId: customerId.toString(),
        customerGroupId: customer.customerGroupId ? customer.customerGroupId.toString() : null,
        couponCodes: validated.couponCodes ?? [],
        isSimulation: false,
        lines: resolvedInputLines.map((l, idx) => {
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

    const lineCalcs = resolvedInputLines.map((l, idx) => {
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

      let resolvedShippingAddressId: bigint | null = null;
      if (validated.shippingAddressId) {
        const custAddr = await tx.customerAddress.findFirst({
          where: {
            OR: [
              { id: BigInt(validated.shippingAddressId) },
              { addressId: BigInt(validated.shippingAddressId) },
            ],
            customerId,
            companyId,
            isActive: true,
            deletedAt: null,
          },
          select: { addressId: true },
        });
        if (!custAddr) {
          throw new Error(`Shipping address #${validated.shippingAddressId} not found or inactive for customer.`);
        }
        resolvedShippingAddressId = custAddr.addressId;
      }

      const seq = await documentSequenceService.generateDocumentNumber(
        {
          companyId: companyId.toString(),
          branchId: branch.id.toString(),
          documentType: 'SALES_ORDER',
        },
        tx
      );

      const maxLineDiscountPercent = lineCalcs.reduce((max, lc) => {
        const d = Number(lc.input.discountPercent || '0');
        return d > max ? d : max;
      }, 0);
      const maxAllowedDiscount = Number(effectivePolicy.maxUnapprovedDiscountPercent);
      const discountRequiresApproval =
        effectivePolicy.requiresManagerApprovalForDiscount &&
        maxLineDiscountPercent > maxAllowedDiscount;
      const shouldPutPendingApproval =
        discountRequiresApproval && validated.submitForApproval !== false;

      const order = await tx.salesOrder.create({
        data: {
          companyId,
          branchId: branch.id,
          customerId,
          orderNumber: seq.documentNumber,
          orderDate: validated.orderDate ? new Date(validated.orderDate) : new Date(),
          deliveryDate: validated.deliveryDate ? new Date(validated.deliveryDate) : null,
          status: shouldPutPendingApproval ? 'PENDING_APPROVAL' : 'DRAFT',
          salesTypeId: effectivePolicy.salesTypeId ? BigInt(effectivePolicy.salesTypeId) : null,
          approvalStatus: discountRequiresApproval ? 'PENDING' : 'NONE',
          paymentStatus: 'UNPAID',
          fulfillmentStatus: 'UNFULFILLED',
          currencyId,
          exchangeRate: new Prisma.Decimal(new Decimal(validated.exchangeRate).toFixed(6)),
          subtotal: new Prisma.Decimal(docTotals.subtotal),
          discountTotal: new Prisma.Decimal(docTotals.discountTotal),
          taxTotal: new Prisma.Decimal(docTotals.taxTotal),
          grandTotal: new Prisma.Decimal(docTotals.grandTotal),
          salesChannel: validated.channel ?? 'DIRECT_SALES',
          salesChannelId: validated.salesChannelId ?? null,
          shippingAddressId: resolvedShippingAddressId,
          deliveryMethodCode: validated.deliveryMethodCode ?? null,
          notes: validated.notes ?? null,
          createdByEmployeeId: actorEmpId!,
          lines: {
            create: [
              ...lineCalcs.map(({ input: l, calc, promoDisc, manualDisc }) => {
                const invRec = invMap.get(l.inventoryItemId);
                const baseSnapshot =
                  typeof l.pricingSnapshot === 'object' && l.pricingSnapshot !== null
                    ? (l.pricingSnapshot as Record<string, unknown>)
                    : {};
                return {
                  inventoryItemId: BigInt(l.inventoryItemId),
                  warehouseId: BigInt(l.warehouseId),
                  orderedQuantity: new Prisma.Decimal(formatDecimal4(l.orderedQuantity)),
                  fulfilledQuantity: new Prisma.Decimal('0.0000'),
                  reservedQuantity: new Prisma.Decimal('0.0000'),
                  unitOfMeasureId: l.salesUnitId ? BigInt(l.salesUnitId) : invRec?.stockUomId ?? null,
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
                  pricingSnapshot: {
                    ...baseSnapshot,
                    skuSnapshot: invRec?.productVariant?.sku ?? invRec?.inventoryCode ?? null,
                    productNameSnapshot: invRec?.productVariant?.product?.name ?? null,
                    conversionFactor: l.conversionFactor ?? '1.000000',
                  },
                  isGiftLine: false,
                  promotionDiscountAmount: new Prisma.Decimal(promoDisc),
                  manualDiscountAmount: new Prisma.Decimal(manualDisc),
                };
              }),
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

      if (discountRequiresApproval && validated.submitForApproval !== false) {
        await salesApprovalService.requestApprovalInTx(tx, {
          companyId,
          salesOrderId: order.id,
          approvalType: 'DISCOUNT_OVERRIDE',
          requestedByEmployeeId: actorEmpId!,
          originalValue: { maxUnapprovedDiscountPercent: maxAllowedDiscount },
          requestedValue: { maxLineDiscountPercent },
          requestReason: `Order discount ${maxLineDiscountPercent}% exceeds policy limit ${maxAllowedDiscount}%`,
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

      await salesAuditService.recordInTx(tx, {
        companyId,
        entityName: 'sales_orders',
        entityId: order.id,
        action: 'CREATE',
        employeeId: actorEmpId,
        newState: {
          orderNumber: order.orderNumber,
          status: shouldPutPendingApproval ? 'PENDING_APPROVAL' : 'DRAFT',
          grandTotal: docTotals.grandTotal,
        },
        domainEvent: {
          eventType: 'sales.order.created',
          aggregateType: 'SalesOrder',
          aggregateId: order.id.toString(),
          timestamp: new Date().toISOString(),
          payload: {
            companyId: companyId.toString(),
            branchId: branch.id.toString(),
            salesOrderId: order.id.toString(),
            orderNumber: order.orderNumber,
            customerId: customerId.toString(),
            status: shouldPutPendingApproval ? 'PENDING_APPROVAL' : 'DRAFT',
            grandTotal: docTotals.grandTotal,
            actorEmployeeId: (actorEmpId ?? BigInt(0)).toString(),
          },
        },
      });

      return this.mapSalesOrderDTO({
        ...order,
        status: shouldPutPendingApproval ? 'PENDING_APPROVAL' : order.status,
      });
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

    const txResult = await prisma.$transaction(async (tx) => {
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

      if (order.approvalStatus === 'REJECTED') {
        throw new Error(
          `Sales Order ${order.orderNumber} was rejected and cannot be confirmed without revision.`
        );
      }

      if (order.status === 'PENDING_APPROVAL') {
        if (order.approvalStatus !== 'APPROVED' && !validated.bypassApproval) {
          throw new Error(
            `Sales Order ${order.orderNumber} is pending manager approval and cannot be confirmed yet.`
          );
        }
      } else if (order.status !== 'DRAFT') {
        throw new Error(
          `Sales Order ${order.orderNumber} cannot be confirmed from ${order.status} status.`
        );
      } else if (order.approvalStatus === 'PENDING' && !validated.bypassApproval) {
        throw new Error(
          `Sales Order ${order.orderNumber} exceeds discount threshold and requires approval before confirmation.`
        );
      }

      const actorEmpId = actorEmployeeId
        ? BigInt(actorEmployeeId)
        : order.createdByEmployeeId;

      const confirmPolicy = await salesPolicyService.resolveEffectivePolicy(
        {
          companyId: order.companyId,
          salesChannelId: order.salesChannelId,
          salesTypeId: order.salesTypeId,
        },
        tx
      );

      if (!validated.bypassCreditCheck) {
        if (order.isCreditHold) {
          throw new Error(
            `CREDIT_HOLD: Sales Order ${order.orderNumber} is blocked on Credit Hold (${order.creditHoldReason ?? 'Limit/hold active'}). Manager credit override required.`
          );
        }

        if (confirmPolicy.requiresCreditCheck) {
          const [approvedCreditApproval, overriddenHold] = await Promise.all([
            tx.salesOrderApproval.findFirst({
              where: {
                salesOrderId: order.id,
                approvalType: 'CREDIT_LIMIT_OVERRIDE',
                status: 'APPROVED',
              },
            }),
            tx.customerCreditHold.findFirst({
              where: {
                salesOrderId: order.id,
                status: 'OVERRIDDEN',
              },
            }),
          ]);

          if (!approvedCreditApproval && !overriddenHold) {
            const creditCheck = await salesCreditService.validateOrderCredit(
              {
                companyId: order.companyId,
                customerId: order.customerId,
                salesOrderId: order.id,
                requestedAmount: order.grandTotal.toString(),
              },
              tx
            );

            if (!creditCheck.approved) {
              return {
                __creditHoldBreach: true as const,
                companyId: order.companyId,
                customerId: order.customerId,
                salesOrderId: order.id,
                creditCheck,
                actorEmpId,
              };
            }
          }
        }
      }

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
        data: {
          status: 'CONFIRMED',
          fulfillmentStatus: order.fulfillmentStatus || 'UNFULFILLED',
        },
        include: {
          customer: true,
          branch: true,
          approvals: true,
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

      await salesAuditService.recordInTx(tx, {
        companyId: confirmed.companyId,
        entityName: 'sales_orders',
        entityId: confirmed.id,
        action: 'CONFIRM',
        employeeId: actorEmpId,
        previousState: { status: order.status },
        newState: { status: 'CONFIRMED', reservationNumber },
        domainEvent: {
          eventType: 'sales.order.confirmed',
          aggregateType: 'SalesOrder',
          aggregateId: confirmed.id.toString(),
          timestamp: new Date().toISOString(),
          payload: {
            companyId: confirmed.companyId.toString(),
            branchId: confirmed.branchId.toString(),
            salesOrderId: confirmed.id.toString(),
            orderNumber: confirmed.orderNumber,
            customerId: confirmed.customerId.toString(),
            status: 'CONFIRMED',
            grandTotal: formatDecimal4(confirmed.grandTotal.toString()),
            actorEmployeeId: (actorEmpId ?? BigInt(0)).toString(),
          },
        },
      });

      if (order.salesChannelId) {
        await salesChannelExecutionService.emitReadyForShipmentEventIfEligible(tx, {
          companyId: order.companyId.toString(),
          salesOrderId: confirmed.id.toString(),
          triggerStage: 'ON_ORDER_CONFIRMED',
        });
      }

      return {
        __creditHoldBreach: false as const,
        dto: this.mapSalesOrderDTO(confirmed),
      };
    });

    if (txResult.__creditHoldBreach) {
      await salesCreditService.recordOrderCreditHold({
        companyId: txResult.companyId,
        customerId: txResult.customerId,
        salesOrderId: txResult.salesOrderId,
        checkResult: txResult.creditCheck,
        actorEmployeeId: txResult.actorEmpId,
      });
      throw new Error(`CREDIT_HOLD: ${txResult.creditCheck.reason}`);
    }

    return txResult.dto;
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
  /**
   * Submit a DRAFT sales order for manager approval
   */
  async submitForApproval(
    input: { salesOrderId: string; reason?: string },
    actorEmployeeId?: string
  ) {
    return prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.findUnique({
        where: { id: BigInt(input.salesOrderId) },
        include: { lines: true },
      });
      if (!order) {
        throw new Error(`Sales Order #${input.salesOrderId} not found.`);
      }
      if (order.status !== 'DRAFT') {
        throw new Error(`Only DRAFT orders can be submitted for approval (current: ${order.status}).`);
      }

      const actorId = actorEmployeeId ? BigInt(actorEmployeeId) : order.createdByEmployeeId;
      const maxDiscount = order.lines.reduce(
        (m, l) => (Number(l.discountPercent) > m ? Number(l.discountPercent) : m),
        0
      );

      await salesApprovalService.requestApprovalInTx(tx, {
        companyId: order.companyId,
        salesOrderId: order.id,
        approvalType: 'DISCOUNT_OVERRIDE',
        requestedByEmployeeId: actorId,
        originalValue: { status: order.status },
        requestedValue: { maxDiscountPercent: maxDiscount },
        requestReason: input.reason ?? 'Commercial exception submitted for manager approval',
      });

      const updated = await tx.salesOrder.findUniqueOrThrow({
        where: { id: order.id },
        include: {
          customer: true,
          branch: true,
          approvals: true,
          salesInvoices: true,
          lines: {
            include: {
              inventoryItem: { include: { productVariant: { include: { product: true } } } },
              warehouse: true,
            },
          },
        },
      });
      return this.mapSalesOrderDTO(updated);
    });
  }

  /**
   * Update a DRAFT Sales Order header and/or lines
   */
  async updateDraftOrder(input: UpdateSalesOrderRequest, actorEmployeeId?: string) {
    const validated = UpdateSalesOrderRequestSchema.parse(input);
    return prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.findUnique({
        where: { id: BigInt(validated.salesOrderId) },
        include: { lines: true },
      });
      if (!order) {
        throw new Error(`Sales Order #${validated.salesOrderId} not found.`);
      }
      if (order.status !== 'DRAFT') {
        throw new Error(`Cannot edit Sales Order ${order.orderNumber} from ${order.status} status.`);
      }
      if (actorEmployeeId) {
        await salesAuthService.assertAuthorized({
          companyId: order.companyId,
          employeeId: actorEmployeeId,
          requiredPermission: 'sales.orders.update',
          branchId: order.branchId,
        });
      }

      let subtotal = order.subtotal;
      let discountTotal = order.discountTotal;
      let taxTotal = order.taxTotal;
      let grandTotal = order.grandTotal;
      let approvalStatus = order.approvalStatus;

      if (validated.lines && validated.lines.length > 0) {
        const effectivePolicy = await salesPolicyService.resolveEffectivePolicy(
          {
            companyId: order.companyId,
            salesChannelId: validated.salesChannelId ?? order.salesChannelId ?? null,
            salesTypeId: validated.salesTypeId ?? order.salesTypeId ?? null,
          },
          tx
        );

        const invRecords = await tx.inventoryItem.findMany({
          where: {
            id: { in: validated.lines.map((l) => BigInt(l.inventoryItemId)) },
            companyId: order.companyId,
          },
          include: { productVariant: { include: { product: true } } },
        });
        const invMap = new Map(invRecords.map((r) => [r.id.toString(), r]));

        const calcs = validated.lines.map((l) => {
          const calc = calculateTransactionLine({
            quantity: l.orderedQuantity,
            unitPrice: l.unitPrice ?? '0.0000',
            discountAmount: new Decimal(l.orderedQuantity)
              .times(new Decimal(l.unitPrice ?? '0.0000'))
              .times(new Decimal(l.discountPercent || '0'))
              .div(100)
              .toFixed(4),
            taxRatePercent: l.taxRate,
          });
          return { input: l, calc };
        });

        const totals = calculateDocumentTotals(
          calcs.map((c) => ({
            grossAmount: c.calc.grossAmount,
            discountAmount: c.calc.discountAmount,
            taxAmount: c.calc.taxAmount,
            lineTotal: c.calc.lineTotal,
          }))
        );
        subtotal = new Prisma.Decimal(totals.subtotal);
        discountTotal = new Prisma.Decimal(totals.discountTotal);
        taxTotal = new Prisma.Decimal(totals.taxTotal);
        grandTotal = new Prisma.Decimal(totals.grandTotal);

        const maxLineDiscount = calcs.reduce(
          (max, c) => Math.max(max, Number(c.input.discountPercent || '0')),
          0
        );
        approvalStatus =
          effectivePolicy.requiresManagerApprovalForDiscount &&
          maxLineDiscount > Number(effectivePolicy.maxUnapprovedDiscountPercent)
            ? 'PENDING'
            : 'NONE';

        await tx.salesOrderLine.deleteMany({ where: { salesOrderId: order.id } });
        await tx.salesOrderLine.createMany({
          data: calcs.map(({ input: l, calc }) => {
            const inv = invMap.get(l.inventoryItemId);
            return {
              salesOrderId: order.id,
              inventoryItemId: BigInt(l.inventoryItemId),
              warehouseId: BigInt(l.warehouseId),
              orderedQuantity: new Prisma.Decimal(formatDecimal4(l.orderedQuantity)),
              fulfilledQuantity: new Prisma.Decimal('0.0000'),
              reservedQuantity: new Prisma.Decimal('0.0000'),
              unitOfMeasureId: l.salesUnitId ? BigInt(l.salesUnitId) : inv?.stockUomId ?? null,
              unitPrice: new Prisma.Decimal(formatDecimal4(l.unitPrice ?? '0.0000')),
              discountPercent: new Prisma.Decimal(new Decimal(l.discountPercent).toFixed(2)),
              taxRate: new Prisma.Decimal(new Decimal(l.taxRate).toFixed(2)),
              lineTotal: new Prisma.Decimal(calc.lineTotal),
              pricingSnapshot: {
                skuSnapshot: inv?.productVariant?.sku ?? inv?.inventoryCode ?? null,
                productNameSnapshot: inv?.productVariant?.product?.name ?? null,
                conversionFactor: l.conversionFactor ?? '1.000000',
              },
            };
          }),
        });
      }

      const updated = await tx.salesOrder.update({
        where: { id: order.id },
        data: {
          ...(validated.customerId ? { customerId: BigInt(validated.customerId) } : {}),
          ...(validated.branchId ? { branchId: BigInt(validated.branchId) } : {}),
          ...(validated.deliveryDate !== undefined
            ? { deliveryDate: validated.deliveryDate ? new Date(validated.deliveryDate) : null }
            : {}),
          ...(validated.salesChannelId !== undefined ? { salesChannelId: validated.salesChannelId } : {}),
          ...(validated.salesTypeId !== undefined
            ? { salesTypeId: validated.salesTypeId ? BigInt(validated.salesTypeId) : null }
            : {}),
          ...(validated.shippingAddressId !== undefined
            ? { shippingAddressId: validated.shippingAddressId ? BigInt(validated.shippingAddressId) : null }
            : {}),
          ...(validated.deliveryMethodCode !== undefined
            ? { deliveryMethodCode: validated.deliveryMethodCode }
            : {}),
          ...(validated.notes !== undefined ? { notes: validated.notes } : {}),
          subtotal,
          discountTotal,
          taxTotal,
          grandTotal,
          approvalStatus,
        },
        include: {
          customer: true,
          branch: true,
          salesType: true,
          approvals: true,
          salesInvoices: true,
          lines: {
            include: {
              inventoryItem: { include: { productVariant: { include: { product: true } } } },
              warehouse: true,
            },
          },
        },
      });

      await salesAuditService.recordInTx(tx, {
        companyId: order.companyId,
        entityName: 'sales_orders',
        entityId: order.id,
        action: 'UPDATE',
        employeeId: actorEmployeeId ? BigInt(actorEmployeeId) : order.createdByEmployeeId,
        previousState: { grandTotal: order.grandTotal.toString() },
        newState: { grandTotal: updated.grandTotal.toString() },
      });

      return this.mapSalesOrderDTO(updated);
    });
  }

  async getSalesOrderById(salesOrderId: string) {
    const order = await prisma.salesOrder.findUnique({
      where: { id: BigInt(salesOrderId) },
      include: {
        customer: true,
        branch: true,
        salesType: true,
        approvals: { orderBy: { requestedAt: 'desc' } },
        fulfillments: { include: { warehouse: true, lines: true }, orderBy: { createdAt: 'desc' } },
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
      salesTypeId: order.salesTypeId ? order.salesTypeId.toString() : null,
      salesTypeCode: order.salesType?.code ?? null,
      salesTypeName: order.salesType?.name ?? null,
      approvalStatus: order.approvalStatus ?? 'NONE',
      paymentStatus: order.paymentStatus ?? 'UNPAID',
      fulfillmentStatus: order.fulfillmentStatus ?? 'UNFULFILLED',
      isCreditHold: Boolean(order.isCreditHold),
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
      approvals: (order.approvals || []).map((a: any) => ({
        id: a.id.toString(),
        approvalType: a.approvalType,
        status: a.status,
        requestReason: a.requestReason,
        decisionNotes: a.decisionNotes,
        createdAt: (a.requestedAt ?? a.createdAt).toISOString(),
        decidedAt: a.decidedAt ? a.decidedAt.toISOString() : null,
      })),
      fulfillments: (order.fulfillments || []).map((f: any) => ({
        id: f.id.toString(),
        fulfillmentNumber: f.fulfillmentNumber,
        warehouseId: f.warehouseId.toString(),
        warehouseName: f.warehouse?.name || '',
        status: f.status,
        createdAt: f.createdAt.toISOString(),
      })),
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
          l.pricingSnapshot?.productNameSnapshot ||
          l.inventoryItem?.productVariant?.product?.name ||
          l.inventoryItem?.inventoryCode ||
          'Item',
        itemSku:
          l.pricingSnapshot?.skuSnapshot ||
          l.inventoryItem?.productVariant?.sku ||
          l.inventoryItem?.inventoryCode ||
          '',
        warehouseId: l.warehouseId.toString(),
        warehouseName: l.warehouse?.name || '',
        orderedQuantity: formatDecimal4(l.orderedQuantity.toString()),
        reservedQuantity: formatDecimal4(l.reservedQuantity.toString()),
        fulfilledQuantity: formatDecimal4(l.fulfilledQuantity.toString()),
        invoicedQuantity: formatDecimal4((l.invoicedQuantity ?? 0).toString()),
        returnedQuantity: formatDecimal4((l.returnedQuantity ?? 0).toString()),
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

