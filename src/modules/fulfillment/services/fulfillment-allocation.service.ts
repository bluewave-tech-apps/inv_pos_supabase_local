/**
 * Fulfillment Creation & Multi-Warehouse Allocation Service
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/services/fulfillment-allocation.service
 */

import { prisma } from "@/lib/db/prisma";
import {
  FULFILLABLE_WAREHOUSE_WHERE,
  NON_FULFILLABLE_WAREHOUSE_TYPE_CODES,
} from "@/modules/warehouse/utils/warehouse-filters";
import type { Prisma } from "@/generated/prisma/client";
import Decimal from "decimal.js";
import {
  CreateFulfillmentRequestSchema,
  AllocateFulfillmentRequestSchema,
  CrossBranchApprovalRequestSchema,
  CancelFulfillmentRequestSchema,
  type CreateFulfillmentRequest,
  type AllocateFulfillmentRequest,
  type CrossBranchApprovalRequest,
  type CancelFulfillmentRequest,
} from "../schemas/fulfillment-allocation.schema";
import type {
  FulfillmentDTO,
  FulfillmentAllocationResponse,
  AllocationSplitDTO,
  FulfillmentStatus,
} from "../types/fulfillment.types";
import { documentSequenceService } from "@/modules/documents/services/document-sequence.service";
import { stockReservationsService } from "@/modules/inventory/services/stock-reservations.service";
import { CountLockService } from "@/modules/stock-count/services/count-lock.service";
import { fulfillmentAuditService } from "./fulfillment-audit.service";
import {
  toBaseQuantity,
  calculateRemainingQuantity,
} from "../utils/fulfillment-math";

export class FulfillmentAllocationService {
  private countLockService = new CountLockService();

  /**
   * Creates a fulfillment and line items from a confirmed Sales Order
   */
  async createFulfillmentFromOrder(
    input: CreateFulfillmentRequest,
    actorEmployeeId?: string | bigint,
  ): Promise<FulfillmentDTO> {
    const validated = CreateFulfillmentRequestSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const salesOrderIdBigInt = BigInt(validated.salesOrderId);

    // 1. Fetch Sales Order
    const salesOrder = await prisma.salesOrder.findFirst({
      where: {
        id: salesOrderIdBigInt,
        companyId: companyIdBigInt,
      },
      include: {
        lines: {
          include: {
            inventoryItem: {
              include: {
                stockUom: true,
              },
            },
            unitOfMeasure: true,
          },
        },
      },
    });

    if (!salesOrder) {
      throw new Error(`Sales Order #${validated.salesOrderId} not found.`);
    }

    // 2. Generate Concurrency-Safe Fulfillment Number
    const fulfillmentNumber = await documentSequenceService.nextNumber({
      companyId: companyIdBigInt,
      branchId: salesOrder.branchId,
      documentType: "FULFILLMENT",
    });

    // 3. Resolve Initial Warehouse
    let resolvedWarehouseId = validated.warehouseId
      ? BigInt(validated.warehouseId)
      : null;
    if (!resolvedWarehouseId) {
      // Check first line's warehouse or default branch warehouse
      if (salesOrder.lines.length > 0 && salesOrder.lines[0].warehouseId) {
        resolvedWarehouseId = salesOrder.lines[0].warehouseId;
      } else {
        const defaultWh = await prisma.warehouse.findFirst({
          where: {
            branchId: salesOrder.branchId,
            ...FULFILLABLE_WAREHOUSE_WHERE,
          },
          select: { id: true },
        });
        resolvedWarehouseId = defaultWh?.id ?? null;
      }
    }

    if (!resolvedWarehouseId) {
      // Fallback to central warehouse
      const centralWh = await prisma.warehouse.findFirst({
        where: { isCentral: true, ...FULFILLABLE_WAREHOUSE_WHERE },
        select: { id: true },
      });
      resolvedWarehouseId = centralWh?.id ?? null;
    }

    if (!resolvedWarehouseId) {
      throw new Error("No eligible warehouse found for fulfillment.");
    }

    // Validate selected warehouse is fulfillable (reject virtual TRANSIT/RETURNS/QUARANTINE warehouses)
    if (typeof prisma.warehouse?.findUnique === "function") {
      const targetWh = await prisma.warehouse.findUnique({
        where: { id: resolvedWarehouseId },
        include: { warehouseType: { select: { code: true } } },
      });
      const whTypeCode = targetWh?.warehouseType?.code;
      if (
        whTypeCode &&
        (NON_FULFILLABLE_WAREHOUSE_TYPE_CODES as readonly string[]).includes(
          whTypeCode,
        )
      ) {
        throw new Error(
          `Warehouse '${targetWh?.name ?? resolvedWarehouseId}' (type ${whTypeCode}) cannot be used for customer order fulfillment.`,
        );
      }
    }

    // 4. Create Fulfillment + Line Items in Transaction with over-allocation lock & guard
    return await prisma.$transaction(async (tx) => {
      if (typeof tx.$queryRaw === "function") {
        await tx.$queryRaw`
          SELECT id FROM public.sales_order_lines
          WHERE sales_order_id = ${salesOrderIdBigInt}
          FOR UPDATE
        `;
      }

      const freshOrderLines =
        typeof tx.salesOrderLine?.findMany === "function"
          ? await tx.salesOrderLine.findMany({
              where: { salesOrderId: salesOrderIdBigInt },
            })
          : salesOrder.lines;
      const orderLineMap = new Map(
        (freshOrderLines ?? salesOrder.lines).map((l: any) => [
          l.id.toString(),
          l,
        ]),
      );

      const existingActiveFulfillments =
        typeof tx.fulfillment?.findMany === "function"
          ? ((await tx.fulfillment.findMany({
              where: {
                salesOrderId: salesOrderIdBigInt,
                companyId: companyIdBigInt,
                status: { not: "CANCELLED" },
              },
              include: { lines: true },
            })) ?? [])
          : [];

      // Aggregate requested quantities per salesOrderLineId across incoming lines
      const incomingByOrderLine = new Map<string, Decimal>();
      for (const reqLine of validated.lines) {
        const prev =
          incomingByOrderLine.get(reqLine.salesOrderLineId) ?? new Decimal(0);
        incomingByOrderLine.set(
          reqLine.salesOrderLineId,
          prev.plus(new Decimal(reqLine.requestedQuantity)),
        );
      }

      for (const [soLineIdStr, requestedTotal] of incomingByOrderLine.entries()) {
        const soLine = orderLineMap.get(soLineIdStr) as any;
        if (!soLine) {
          throw new Error(
            `Sales Order line #${soLineIdStr} does not belong to Sales Order ${salesOrder.orderNumber}.`,
          );
        }

        if (soLine.orderedQuantity !== undefined && soLine.orderedQuantity !== null) {
          const ordered = new Decimal(soLine.orderedQuantity.toString());
          const fulfilled = new Decimal(soLine.fulfilledQuantity?.toString() ?? "0");
          const activeAllocated = existingActiveFulfillments
            .flatMap((f: any) => f.lines ?? [])
            .filter((fl: any) => fl.salesOrderLineId?.toString() === soLineIdStr)
            .reduce((acc: Decimal, fl: any) => {
              const openQty = Decimal.max(
                0,
                new Decimal(fl.requestedQuantity?.toString() ?? "0")
                  .minus(fl.issuedQuantity?.toString() ?? "0")
                  .minus(fl.cancelledQuantity?.toString() ?? "0"),
              );
              return acc.plus(openQty);
            }, new Decimal(0));

          const remainingAllocatable = Decimal.max(
            0,
            ordered.minus(fulfilled).minus(activeAllocated),
          );

          if (requestedTotal.gt(remainingAllocatable)) {
            throw new Error(
              `Over-allocation blocked for Sales Order line #${soLineIdStr}: requested ${requestedTotal.toFixed(4)}, remaining allocatable ${remainingAllocatable.toFixed(4)} (already fulfilled ${fulfilled.toFixed(4)}, actively allocated ${activeAllocated.toFixed(4)}).`,
            );
          }
        }
      }

      const fulfillment = await tx.fulfillment.create({
        data: {
          companyId: companyIdBigInt,
          branchId: salesOrder.branchId,
          warehouseId: resolvedWarehouseId,
          salesOrderId: salesOrderIdBigInt,
          fulfillmentNumber,
          status: "PENDING_ALLOCATION",
          priority: validated.priority,
          shippingAddressId: validated.shippingAddressId
            ? BigInt(validated.shippingAddressId)
            : salesOrder.shippingAddressId,
          notes: validated.notes ?? null,
          lines: {
            create: validated.lines.map((line) => {
              const soLine = salesOrder.lines.find(
                (l) => l.id.toString() === line.salesOrderLineId,
              );
              const uomId = line.unitOfMeasureId
                ? BigInt(line.unitOfMeasureId)
                : (soLine?.unitOfMeasureId ?? soLine?.inventoryItem.stockUomId);
              const baseUomId = soLine?.inventoryItem.stockUomId ?? uomId;

              return {
                salesOrderLineId: BigInt(line.salesOrderLineId),
                inventoryItemId: BigInt(line.inventoryItemId),
                unitOfMeasureId: uomId!,
                baseUnitOfMeasureId: baseUomId!,
                conversionFactor: "1.0000",
                requestedQuantity: new Decimal(line.requestedQuantity).toFixed(
                  4,
                ),
                reservedQuantity: "0.0000",
                pickedQuantity: "0.0000",
                acceptedQuantity: "0.0000",
                packedQuantity: "0.0000",
                issuedQuantity: "0.0000",
                cancelledQuantity: "0.0000",
                notes: line.notes ?? null,
              };
            }),
          },
        },
        include: {
          lines: {
            include: {
              inventoryItem: {
                select: {
                  inventoryCode: true,
                  stockUom: { select: { name: true } },
                },
              },
              unitOfMeasure: { select: { name: true } },
              baseUnitOfMeasure: { select: { name: true } },
            },
          },
          warehouse: { select: { name: true } },
          branch: { select: { name: true } },
          salesOrder: { select: { orderNumber: true } },
        },
      });

      // Transition confirmed Sales Order into PROCESSING when fulfillment is created
      if (salesOrder.status === "CONFIRMED" && typeof tx.salesOrder?.update === "function") {
        await tx.salesOrder.update({
          where: { id: salesOrder.id },
          data: { status: "PROCESSING" },
        });
      }

      // Audit Log
      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBigInt,
          fulfillmentId: fulfillment.id,
          previousStatus: "DRAFT",
          newStatus: "PENDING_ALLOCATION",
          changedByEmployeeId: actorEmployeeId,
          operationType: "CREATE_FULFILLMENT",
          reason: "Fulfillment order generated from sales order",
        },
        tx,
      );

      return this.mapToDto(fulfillment);
    });
  }

  /**
   * Multi-warehouse allocation with precedence and deterministic stock reservation
   */
  async allocateFulfillment(
    input: AllocateFulfillmentRequest,
    actorEmployeeId?: string | bigint,
  ): Promise<FulfillmentAllocationResponse> {
    const validated = AllocateFulfillmentRequestSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const fulfillmentIdBigInt = BigInt(validated.fulfillmentId);

    // 1. Load Fulfillment with Lines
    const fulfillment = await prisma.fulfillment.findFirst({
      where: {
        id: fulfillmentIdBigInt,
        companyId: companyIdBigInt,
      },
      include: {
        lines: true,
        salesOrder: { select: { branchId: true, orderNumber: true } },
      },
    });

    if (!fulfillment) {
      throw new Error(`Fulfillment #${validated.fulfillmentId} not found.`);
    }

    if (
      fulfillment.status !== "DRAFT" &&
      fulfillment.status !== "PENDING_ALLOCATION" &&
      fulfillment.status !== "WAITING_STOCK"
    ) {
      throw new Error(
        `Fulfillment #${fulfillment.fulfillmentNumber} cannot be allocated in ${fulfillment.status} status.`,
      );
    }

    // 2. Resolve Target Warehouse
    let targetWhId = validated.targetWarehouseId
      ? BigInt(validated.targetWarehouseId)
      : fulfillment.warehouseId;

    const targetWarehouse = await prisma.warehouse.findUnique({
      where: { id: targetWhId },
      select: { id: true, branchId: true, name: true },
    });

    if (!targetWarehouse) {
      throw new Error(`Target warehouse #${targetWhId} not found.`);
    }

    // 3. Cross-Branch Check
    const isCrossBranch =
      targetWarehouse.branchId !== fulfillment.salesOrder.branchId;
    if (
      isCrossBranch &&
      !fulfillment.crossBranchApproved &&
      !validated.forceCrossBranchApproval
    ) {
      return {
        success: false,
        fulfillmentId: fulfillment.id.toString(),
        fulfillmentNumber: fulfillment.fulfillmentNumber,
        status: fulfillment.status,
        allocatedWarehouseId: targetWarehouse.id.toString(),
        hasBackorders: false,
        requiresCrossBranchApproval: true,
      };
    }

    // 4. Stock Count Lock Enforcement
    const lockEvaluation = await this.countLockService.evaluateLock({
      companyId: validated.companyId,
      warehouseId: targetWhId.toString(),
    });

    if (lockEvaluation.isLocked) {
      if (lockEvaluation.lockMode === "HARD_FREEZE") {
        throw new Error(
          `Warehouse '${targetWarehouse.name}' is under HARD_FREEZE stock count lock. Allocation blocked.`,
        );
      }
      if (lockEvaluation.requiresSupervisorOverride) {
        throw new Error(
          `Warehouse '${targetWarehouse.name}' is under active stock count lock. Supervisor override required.`,
        );
      }
    }

    // 5. Reuse existing active SALES_ORDER stock reservation if it already covers the target warehouse,
    // otherwise reserve atomically through StockReservationsService.
    let reservationResult: {
      id: string;
      lines: Array<{
        inventoryItemId: string;
        warehouseId?: string;
        quantityReserved: string | number;
      }>;
    } | null = null;

    if (
      fulfillment.salesOrder?.orderNumber &&
      typeof prisma.stockReservation?.findFirst === "function"
    ) {
      const existingOrderRes = await prisma.stockReservation.findFirst({
        where: {
          companyId: companyIdBigInt,
          referenceType: "SALES_ORDER",
          referenceId: fulfillment.salesOrder.orderNumber,
          status: { in: ["ACTIVE", "PARTIALLY_FULFILLED"] },
        },
        include: { lines: true },
      });

      if (existingOrderRes) {
        const otherClaimedLines =
          typeof prisma.fulfillmentLineItem?.findMany === "function"
            ? ((await prisma.fulfillmentLineItem.findMany({
                where: {
                  stockReservationId: existingOrderRes.id,
                  fulfillmentId: { not: fulfillment.id },
                  fulfillment: { status: { not: "CANCELLED" } },
                },
              })) ?? [])
            : [];

        const unclaimedByLine = new Map<string, Decimal>();
        const coveredAtTargetWh = fulfillment.lines.every((fLine) => {
          const matchingLines = existingOrderRes.lines.filter(
            (rl) =>
              rl.inventoryItemId === fLine.inventoryItemId &&
              rl.warehouseId === targetWhId,
          );
          const remainingRes = matchingLines.reduce((acc, rl) => {
            const rem = Decimal.max(
              0,
              new Decimal(rl.quantityReserved.toString())
                .minus(rl.quantityFulfilled.toString())
                .minus(rl.quantityReleased.toString()),
            );
            return acc.plus(rem);
          }, new Decimal(0));

          const claimedByOthers = otherClaimedLines
            .filter((cl: any) => cl.inventoryItemId === fLine.inventoryItemId)
            .reduce((acc: Decimal, cl: any) => {
              const openClaim = Decimal.max(
                0,
                new Decimal(cl.reservedQuantity.toString())
                  .minus(cl.issuedQuantity?.toString() ?? "0")
                  .minus(cl.cancelledQuantity?.toString() ?? "0"),
              );
              return acc.plus(openClaim);
            }, new Decimal(0));

          const unclaimed = Decimal.max(0, remainingRes.minus(claimedByOthers));
          const lineCap = Decimal.min(
            new Decimal(fLine.requestedQuantity.toString()),
            unclaimed,
          );
          unclaimedByLine.set(fLine.id.toString(), lineCap);
          return unclaimed.gt(0);
        });

        if (coveredAtTargetWh) {
          reservationResult = {
            id: existingOrderRes.id.toString(),
            lines: fulfillment.lines.map((fLine) => ({
              inventoryItemId: fLine.inventoryItemId.toString(),
              warehouseId: targetWhId.toString(),
              quantityReserved: (
                unclaimedByLine.get(fLine.id.toString()) ?? new Decimal(0)
              ).toFixed(4),
            })),
          };
        }
      }
    }

    if (!reservationResult) {
      const reservationExpiresAt = new Date();
      reservationExpiresAt.setHours(reservationExpiresAt.getHours() + 48); // 48-hour default reservation window

      const reservationLines = fulfillment.lines.map((l) => ({
        inventoryItemId: l.inventoryItemId.toString(),
        warehouseId: targetWhId.toString(),
        quantityRequested: new Decimal(l.requestedQuantity).toFixed(4),
      }));

      try {
        reservationResult = await stockReservationsService.createReservation(
          {
            companyId: validated.companyId,
            referenceType: "FULFILLMENT",
            referenceId: fulfillment.fulfillmentNumber,
            expiresAt: reservationExpiresAt.toISOString(),
            notes: `Stock reserved for Fulfillment #${fulfillment.fulfillmentNumber}`,
            allowPartialAllocation: true,
            lines: reservationLines,
          },
          actorEmployeeId?.toString(),
        );
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Stock reservation failed";
        throw new Error(`Allocation stock reservation failed: ${message}`);
      }
    }

    // 6. Update Fulfillment and Lines in DB
    const resIdBigInt = BigInt(reservationResult.id);
    let allFulfilled = true;
    let anyFulfilled = false;

    await prisma.$transaction(async (tx) => {
      for (const line of fulfillment.lines) {
        const resLine = reservationResult.lines.find(
          (rl) => rl.inventoryItemId === line.inventoryItemId.toString(),
        );
        const requestedQty = new Decimal(line.requestedQuantity);
        const reservedQty = Decimal.min(
          new Decimal(resLine?.quantityReserved ?? 0),
          requestedQty,
        );

        if (reservedQty.gte(requestedQty)) {
          anyFulfilled = true;
        } else if (reservedQty.gt(0)) {
          anyFulfilled = true;
          allFulfilled = false;
        } else {
          allFulfilled = false;
        }

        await tx.fulfillmentLineItem.update({
          where: { id: line.id },
          data: {
            stockReservationId: resIdBigInt,
            reservedQuantity: reservedQty.toFixed(4),
          },
        });
      }

      const newStatus: FulfillmentStatus = allFulfilled
        ? "RESERVED"
        : anyFulfilled
          ? "PARTIALLY_FULFILLED"
          : "WAITING_STOCK";

      await tx.fulfillment.update({
        where: { id: fulfillment.id },
        data: {
          warehouseId: targetWhId,
          status: newStatus,
          allocatedAt: new Date(),
          crossBranchApproved: isCrossBranch
            ? true
            : fulfillment.crossBranchApproved,
        },
      });

      // Audit status transition
      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBigInt,
          fulfillmentId: fulfillment.id,
          previousStatus: fulfillment.status,
          newStatus,
          changedByEmployeeId: actorEmployeeId,
          operationType: "ALLOCATE_FULFILLMENT",
          reason: `Stock allocated to warehouse #${targetWhId}`,
        },
        tx,
      );
    });

    return {
      success: true,
      fulfillmentId: fulfillment.id.toString(),
      fulfillmentNumber: fulfillment.fulfillmentNumber,
      status: allFulfilled
        ? "RESERVED"
        : anyFulfilled
          ? "PARTIALLY_FULFILLED"
          : "WAITING_STOCK",
      allocatedWarehouseId: targetWarehouse.id.toString(),
      hasBackorders: !allFulfilled,
      requiresCrossBranchApproval: false,
      reservationId: reservationResult.id,
    };
  }

  /**
   * Split an unfulfilled or partially fulfilled fulfillment across available warehouses
   */
  async splitAllocationAcrossWarehouses(
    fulfillmentId: string,
    companyId: string,
    actorEmployeeId?: string | bigint,
  ): Promise<AllocationSplitDTO[]> {
    const fulfillment = await prisma.fulfillment.findFirst({
      where: {
        id: BigInt(fulfillmentId),
        companyId: BigInt(companyId),
      },
      include: {
        lines: {
          include: {
            inventoryItem: true,
          },
        },
      },
    });

    if (!fulfillment) {
      throw new Error(`Fulfillment #${fulfillmentId} not found.`);
    }

    // Find warehouses in company with available stock for these items
    const itemIds = fulfillment.lines.map((l) => l.inventoryItemId);
    const stockRows = await prisma.stockBalance.findMany({
      where: {
        companyId: BigInt(companyId),
        inventoryItemId: { in: itemIds },
        stockStatus: "AVAILABLE",
      },
      include: {
        warehouse: { select: { id: true, name: true } },
      },
    });

    const splitsMap = new Map<string, AllocationSplitDTO>();

    for (const line of fulfillment.lines) {
      const requestedQty = new Decimal(line.requestedQuantity);
      let remaining = new Decimal(line.requestedQuantity).sub(
        line.reservedQuantity,
      );

      if (remaining.lte(0)) continue;

      const matchingStock = stockRows.filter(
        (sr) => sr.inventoryItemId === line.inventoryItemId,
      );

      for (const stock of matchingStock) {
        if (remaining.lte(0)) break;
        const avail = new Decimal(stock.quantityOnHand).sub(
          stock.quantityReserved,
        );
        if (avail.lte(0)) continue;

        const allocQty = Decimal.min(remaining, avail);
        const whIdStr = stock.warehouse.id.toString();

        if (!splitsMap.has(whIdStr)) {
          splitsMap.set(whIdStr, {
            warehouseId: whIdStr,
            warehouseName: stock.warehouse.name,
            allocatedLines: [],
          });
        }

        const split = splitsMap.get(whIdStr)!;
        remaining = remaining.sub(allocQty);

        split.allocatedLines.push({
          salesOrderLineId: line.salesOrderLineId.toString(),
          inventoryItemId: line.inventoryItemId.toString(),
          requestedQuantity: requestedQty.toNumber(),
          allocatedQuantity: allocQty.toNumber(),
          backorderedQuantity: remaining.isNegative()
            ? 0
            : remaining.toNumber(),
        });
      }
    }

    return Array.from(splitsMap.values());
  }

  /**
   * Approves cross-branch fulfillment assignment
   */
  async approveCrossBranchFulfillment(
    input: CrossBranchApprovalRequest,
    actorEmployeeId?: string | bigint,
  ): Promise<FulfillmentDTO> {
    const validated = CrossBranchApprovalRequestSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const fulfillmentIdBigInt = BigInt(validated.fulfillmentId);

    const updated = await prisma.$transaction(async (tx) => {
      const fulfillment = await tx.fulfillment.update({
        where: {
          id: fulfillmentIdBigInt,
          companyId: companyIdBigInt,
        },
        data: {
          crossBranchApproved: true,
          crossBranchApprovedById: actorEmployeeId
            ? BigInt(actorEmployeeId)
            : null,
          crossBranchApprovedAt: new Date(),
          notes: validated.reason,
        },
        include: {
          lines: true,
          warehouse: { select: { name: true } },
          branch: { select: { name: true } },
          salesOrder: { select: { orderNumber: true } },
        },
      });

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBigInt,
          fulfillmentId: fulfillment.id,
          previousStatus: fulfillment.status,
          newStatus: fulfillment.status,
          changedByEmployeeId: actorEmployeeId,
          operationType: "APPROVE_CROSS_BRANCH",
          reason: validated.reason,
        },
        tx,
      );

      return fulfillment;
    });

    return this.mapToDto(updated);
  }

  /**
   * Cancels fulfillment and safely releases stock reservations
   */
  async cancelFulfillment(
    input: CancelFulfillmentRequest,
    actorEmployeeId?: string | bigint,
  ): Promise<FulfillmentDTO> {
    const validated = CancelFulfillmentRequestSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const fulfillmentIdBigInt = BigInt(validated.fulfillmentId);

    const fulfillment = await prisma.fulfillment.findFirst({
      where: {
        id: fulfillmentIdBigInt,
        companyId: companyIdBigInt,
      },
      include: {
        lines: true,
      },
    });

    if (!fulfillment) {
      throw new Error(`Fulfillment #${validated.fulfillmentId} not found.`);
    }

    if (
      fulfillment.status === "DISPATCHED" ||
      fulfillment.status === "COMPLETED" ||
      fulfillment.status === "CANCELLED"
    ) {
      throw new Error(
        `Fulfillment #${fulfillment.fulfillmentNumber} cannot be cancelled in ${fulfillment.status} status.`,
      );
    }

    // Collect reservation IDs to release (ONLY FULFILLMENT-owned reservations not shared by other active fulfillments;
    // NEVER release a SALES_ORDER-owned StockReservation when cancelling a Fulfillment)
    const reservationIds = Array.from(
      new Set(
        fulfillment.lines
          .map((l) => l.stockReservationId)
          .filter((id): id is bigint => id !== null),
      ),
    );

    if (reservationIds.length > 0) {
      const reservationHeaders =
        typeof prisma.stockReservation?.findMany === "function"
          ? ((await prisma.stockReservation.findMany({
              where: { id: { in: reservationIds } },
              select: { id: true, referenceType: true },
            })) ?? [])
          : [];

      const otherActiveRefs =
        typeof prisma.fulfillmentLineItem?.findMany === "function"
          ? ((await prisma.fulfillmentLineItem.findMany({
              where: {
                stockReservationId: { in: reservationIds },
                fulfillmentId: { not: fulfillment.id },
                fulfillment: { status: { not: "CANCELLED" } },
              },
              select: { stockReservationId: true },
            })) ?? [])
          : [];

      const sharedResIds = new Set(
        otherActiveRefs
          .map((r: any) => r.stockReservationId?.toString())
          .filter(Boolean),
      );
      const headerMap = new Map(
        reservationHeaders.map((h: any) => [h.id.toString(), h]),
      );

      for (const resId of reservationIds) {
        const header = headerMap.get(resId.toString());
        // If header lookup succeeded, only release FULFILLMENT-owned reservations
        if (header && header.referenceType !== "FULFILLMENT") {
          continue;
        }
        // If header lookup is unavailable (e.g. partial mock without findMany), skip if shared or fall back cautiously
        if (sharedResIds.has(resId.toString())) {
          continue;
        }
        try {
          await stockReservationsService.releaseReservation(
            {
              reservationId: resId.toString(),
              reason: `Fulfillment #${fulfillment.fulfillmentNumber} cancelled: ${validated.reason}`,
            },
            actorEmployeeId?.toString(),
          );
        } catch (err: unknown) {
          console.warn(`Could not release reservation #${resId}:`, err);
        }
      }
    }

    // Update fulfillment status & zero line reservations
    const updated = await prisma.$transaction(async (tx) => {
      if (typeof tx.fulfillmentLineItem?.update === "function") {
        for (const line of fulfillment.lines) {
          const cancelledQty = Decimal.max(
            0,
            new Decimal(line.requestedQuantity?.toString() ?? "0").minus(
              line.issuedQuantity?.toString() ?? "0",
            ),
          );
          await tx.fulfillmentLineItem.update({
            where: { id: line.id },
            data: {
              reservedQuantity: "0.0000",
              cancelledQuantity: cancelledQty.toFixed(4),
              stockReservationId: null,
            },
          });
        }
      }

      const result = await tx.fulfillment.update({
        where: { id: fulfillment.id },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancelledByEmployeeId: actorEmployeeId
            ? BigInt(actorEmployeeId)
            : null,
          cancellationReason: validated.reason,
        },
        include: {
          lines: true,
          warehouse: { select: { name: true } },
          branch: { select: { name: true } },
          salesOrder: { select: { orderNumber: true } },
        },
      });

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBigInt,
          fulfillmentId: fulfillment.id,
          previousStatus: fulfillment.status,
          newStatus: "CANCELLED",
          changedByEmployeeId: actorEmployeeId,
          operationType: "CANCEL_FULFILLMENT",
          reason: validated.reason,
        },
        tx,
      );

      return result;
    });

    return this.mapToDto(updated);
  }

  private mapToDto(entity: any): FulfillmentDTO {
    return {
      id: entity.id.toString(),
      companyId: entity.companyId.toString(),
      branchId: entity.branchId.toString(),
      warehouseId: entity.warehouseId.toString(),
      warehouseName: entity.warehouse?.name,
      branchName: entity.branch?.name,
      salesOrderId: entity.salesOrderId.toString(),
      salesOrderNumber: entity.salesOrder?.orderNumber,
      fulfillmentNumber: entity.fulfillmentNumber,
      status: entity.status,
      priority: entity.priority,
      sourceChannel: entity.sourceChannel,
      posSessionId: entity.posSessionId?.toString() ?? null,
      shippingAddressId: entity.shippingAddressId?.toString() ?? null,
      crossBranchApproved: entity.crossBranchApproved,
      crossBranchApprovedById:
        entity.crossBranchApprovedById?.toString() ?? null,
      crossBranchApprovedAt:
        entity.crossBranchApprovedAt?.toISOString() ?? null,
      notes: entity.notes,
      allocatedAt: entity.allocatedAt?.toISOString() ?? null,
      pickedAt: entity.pickedAt?.toISOString() ?? null,
      packedAt: entity.packedAt?.toISOString() ?? null,
      completedAt: entity.completedAt?.toISOString() ?? null,
      cancelledAt: entity.cancelledAt?.toISOString() ?? null,
      cancellationReason: entity.cancellationReason,
      createdAt: entity.createdAt.toISOString(),
      updatedAt: entity.updatedAt.toISOString(),
      lines: (entity.lines ?? []).map((l: any) => ({
        id: l.id.toString(),
        fulfillmentId: l.fulfillmentId.toString(),
        salesOrderLineId: l.salesOrderLineId.toString(),
        inventoryItemId: l.inventoryItemId.toString(),
        unitOfMeasureId: l.unitOfMeasureId.toString(),
        baseUnitOfMeasureId: l.baseUnitOfMeasureId.toString(),
        conversionFactor: Number(l.conversionFactor),
        stockReservationId: l.stockReservationId?.toString() ?? null,
        requestedQuantity: Number(l.requestedQuantity),
        reservedQuantity: Number(l.reservedQuantity),
        pickedQuantity: Number(l.pickedQuantity),
        acceptedQuantity: Number(l.acceptedQuantity),
        packedQuantity: Number(l.packedQuantity),
        issuedQuantity: Number(l.issuedQuantity),
        cancelledQuantity: Number(l.cancelledQuantity),
        notes: l.notes,
      })),
    };
  }
}

export const fulfillmentAllocationService = new FulfillmentAllocationService();
