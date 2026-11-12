/**
 * Transfer Request Lifecycle Service (Draft, Update, Submit, Cancel, Close Balance, Query)
 * Feature: 011-inventory-transfers (US1: T014, US6: T050)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import {
  CreateTransferRequestSchema,
  UpdateTransferDraftSchema,
  SubmitTransferRequestSchema,
  CancelTransferRequestSchema,
  CloseRemainingBalanceSchema,
  ListTransfersQuerySchema,
  type CreateTransferRequestInput,
  type UpdateTransferDraftInput,
  type SubmitTransferRequestInput,
  type CancelTransferRequestInput,
  type CloseRemainingBalanceInput,
  type ListTransfersQueryInput,
} from '../schemas/transfer-request.schema';
import { transferSettingsService } from './transfer-settings.service';
import { transferAuditService } from './transfer-audit.service';
import { transferCancellationService } from './transfer-cancellation.service';
import { transferReservationService } from './transfer-reservation.service';
import {
  toTransferDecimal,
  formatQty4,
  formatCost4,
  calculateRemainingToDispatch,
  calculateRemainingInTransit,
} from '../utils/transfer-math';

export class TransferRequestService {
  /**
   * Generates a unique sequential-style transfer number.
   */
  private generateTransferNumber(): string {
    const year = new Date().getFullYear();
    const stamp = Date.now().toString().slice(-6);
    const rand = Math.floor(Math.random() * 900 + 100);
    return `TRF-${year}-${stamp}${rand}`;
  }

  /**
   * Queries real-time AVAILABLE stock (quantity_on_hand - quantity_reserved)
   * at a given warehouse for a list of inventory items.
   */
  async getAvailableStockAtWarehouse(
    companyId: bigint,
    warehouseId: bigint,
    inventoryItemIds: bigint[],
    externalTx?: Prisma.TransactionClient
  ): Promise<Map<string, { onHand: string; reserved: string; available: string }>> {
    const db = externalTx ?? prisma;
    const balances = await db.stockBalance.findMany({
      where: {
        companyId,
        warehouseId,
        inventoryItemId: { in: inventoryItemIds },
        stockStatus: 'AVAILABLE',
      },
    });

    const resultMap = new Map<string, { onHand: string; reserved: string; available: string }>();

    for (const id of inventoryItemIds) {
      resultMap.set(id.toString(), {
        onHand: '0.0000',
        reserved: '0.0000',
        available: '0.0000',
      });
    }

    const aggMap = new Map<
      string,
      { onHand: ReturnType<typeof toTransferDecimal>; reserved: ReturnType<typeof toTransferDecimal> }
    >();

    for (const b of balances) {
      const key = b.inventoryItemId.toString();
      const curr = aggMap.get(key) ?? {
        onHand: toTransferDecimal(0),
        reserved: toTransferDecimal(0),
      };
      curr.onHand = curr.onHand.plus(toTransferDecimal(b.quantityOnHand.toString()));
      curr.reserved = curr.reserved.plus(toTransferDecimal(b.quantityReserved.toString()));
      aggMap.set(key, curr);
    }

    for (const [key, val] of aggMap.entries()) {
      const avail = val.onHand.minus(val.reserved);
      resultMap.set(key, {
        onHand: formatQty4(val.onHand),
        reserved: formatQty4(val.reserved),
        available: formatQty4(avail.isNegative() ? 0 : avail),
      });
    }

    return resultMap;
  }

  /**
   * Resolves the current unit cost of an inventory item at the source warehouse
   * from the latest inventory ledger entry or product variant cost price.
   */
  async resolveSourceUnitCost(
    companyId: bigint,
    sourceWarehouseId: bigint,
    inventoryItemId: bigint,
    externalTx?: Prisma.TransactionClient
  ): Promise<string> {
    const db = externalTx ?? prisma;

    const latestLedger = await db.inventoryLedgerEntry.findFirst({
      where: {
        companyId,
        warehouseId: sourceWarehouseId,
        inventoryItemId,
        unitCost: { not: null },
      },
      orderBy: { id: 'desc' },
      select: { unitCost: true },
    });

    if (latestLedger?.unitCost) {
      return formatCost4(latestLedger.unitCost.toString());
    }

    const anyCompanyLedger = await db.inventoryLedgerEntry.findFirst({
      where: {
        companyId,
        inventoryItemId,
        unitCost: { not: null },
      },
      orderBy: { id: 'desc' },
      select: { unitCost: true },
    });

    if (anyCompanyLedger?.unitCost) {
      return formatCost4(anyCompanyLedger.unitCost.toString());
    }

    return '0.0000';
  }

  /**
   * Validates that source and destination warehouses are distinct, belong to the
   * same company, and are not the Virtual Transit Warehouse.
   */
  private async validateWarehouses(
    companyId: bigint,
    sourceWarehouseId: bigint,
    destinationWarehouseId: bigint,
    tx: Prisma.TransactionClient
  ) {
    if (sourceWarehouseId === destinationWarehouseId) {
      throw new Error('Source warehouse and destination warehouse must be distinct.');
    }

    // Ensure Virtual Transit Warehouse is never manually selected as origin or destination (FR-005)
    await transferSettingsService.assertNotTransitWarehouse(
      sourceWarehouseId,
      'Transfer Source Warehouse',
      tx
    );
    await transferSettingsService.assertNotTransitWarehouse(
      destinationWarehouseId,
      'Transfer Destination Warehouse',
      tx
    );

    const [sourceWh, destWh] = await Promise.all([
      tx.warehouse.findUnique({
        where: { id: sourceWarehouseId },
        include: { branch: { select: { companyId: true } } },
      }),
      tx.warehouse.findUnique({
        where: { id: destinationWarehouseId },
        include: { branch: { select: { companyId: true } } },
      }),
    ]);

    if (!sourceWh) {
      throw new Error(`Source warehouse #${sourceWarehouseId.toString()} not found.`);
    }
    if (!destWh) {
      throw new Error(`Destination warehouse #${destinationWarehouseId.toString()} not found.`);
    }

    if (sourceWh.branch.companyId !== companyId) {
      throw new Error(
        `Source warehouse ${sourceWh.warehouseCode} does not belong to company #${companyId.toString()}.`
      );
    }
    if (destWh.branch.companyId !== companyId) {
      throw new Error(
        `Destination warehouse ${destWh.warehouseCode} does not belong to company #${companyId.toString()}.`
      );
    }
  }

  /**
   * Creates a new Transfer Request (in DRAFT or immediately SUBMITTED to PENDING_APPROVAL).
   */
  async createTransferRequest(
    input: CreateTransferRequestInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = CreateTransferRequestSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const sourceWarehouseId = BigInt(validated.sourceWarehouseId);
    const destinationWarehouseId = BigInt(validated.destinationWarehouseId);

    const executeCreate = async (tx: Prisma.TransactionClient) => {
      // Idempotency check
      if (validated.idempotencyKey) {
        const existing = await tx.inventoryTransfer.findUnique({
          where: { idempotencyKey: validated.idempotencyKey },
          include: {
            items: true,
            sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
            destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
          },
        });
        if (existing) {
          return existing;
        }
      }

      // Ensure singleton Virtual Transit Warehouse & settings exist for company
      await transferSettingsService.getOrCreateSettings(companyId, tx);

      // Validate source and destination warehouses
      await this.validateWarehouses(companyId, sourceWarehouseId, destinationWarehouseId, tx);

      // Resolve actor employee
      let requesterId: bigint;
      if (validated.requestedByEmployeeId) {
        requesterId = BigInt(validated.requestedByEmployeeId);
      } else {
        const emp = await tx.employee.findFirst({
          where: { primaryBranch: { companyId }, status: 'ACTIVE' },
          orderBy: { id: 'asc' },
        });
        if (!emp) {
          const fallbackEmp = await tx.employee.findFirstOrThrow({
            where: { status: 'ACTIVE' },
            orderBy: { id: 'asc' },
          });
          requesterId = fallbackEmp.id;
        } else {
          requesterId = emp.id;
        }
      }

      // Check for duplicate items in request lines
      const itemIds = validated.items.map((i) => BigInt(i.inventoryItemId));
      const uniqueItemIds = new Set(itemIds.map((id) => id.toString()));
      if (uniqueItemIds.size !== itemIds.length) {
        throw new Error('Duplicate inventory items are not allowed in the same transfer request.');
      }

      // Load and validate inventory items
      const inventoryItems = await tx.inventoryItem.findMany({
        where: {
          id: { in: itemIds },
          companyId,
        },
        include: {
          warehouseSettings: {
            where: {
              warehouseId: { in: [sourceWarehouseId, destinationWarehouseId] },
            },
          },
        },
      });

      if (inventoryItems.length !== itemIds.length) {
        throw new Error(
          'One or more requested inventory items were not found or do not belong to this company.'
        );
      }

      const itemById = new Map(inventoryItems.map((item) => [item.id.toString(), item]));

      for (const reqLine of validated.items) {
        const invItem = itemById.get(String(reqLine.inventoryItemId))!;
        if (invItem.status !== 'ACTIVE' || invItem.isArchived) {
          throw new Error(
            `Inventory item ${invItem.inventoryCode} is not active and cannot be transferred.`
          );
        }

        const blockedSetting = invItem.warehouseSettings.find((s) => !s.isTransferAllowed);
        if (blockedSetting) {
          throw new Error(
            `Inventory item ${invItem.inventoryCode} is restricted from transfers at warehouse #${blockedSetting.warehouseId.toString()}.`
          );
        }
      }

      // If submitImmediately is true, verify real-time available stock at source warehouse
      if (validated.submitImmediately) {
        const stockMap = await this.getAvailableStockAtWarehouse(
          companyId,
          sourceWarehouseId,
          itemIds,
          tx
        );

        for (const reqLine of validated.items) {
          const key = String(reqLine.inventoryItemId);
          const invItem = itemById.get(key)!;
          const availInfo = stockMap.get(key);
          const availDec = toTransferDecimal(availInfo?.available ?? '0');
          const reqDec = toTransferDecimal(reqLine.quantityRequested);

          if (reqDec.greaterThan(availDec)) {
            throw new Error(
              `Insufficient available stock at source warehouse for item ${invItem.inventoryCode}: requested ${reqDec.toFixed(4)}, available ${availDec.toFixed(4)}.`
            );
          }
        }
      }

      // Resolve unit costs for all lines
      const lineCreations = await Promise.all(
        validated.items.map(async (reqLine) => {
          const invItem = itemById.get(String(reqLine.inventoryItemId))!;
          const unitCost = await this.resolveSourceUnitCost(
            companyId,
            sourceWarehouseId,
            invItem.id,
            tx
          );
          return {
            inventoryItemId: invItem.id,
            productVariantId: invItem.productVariantId,
            uomId: BigInt(reqLine.uomId),
            quantityRequested: formatQty4(reqLine.quantityRequested),
            unitCost: formatCost4(unitCost),
            notes: reqLine.notes ?? null,
          };
        })
      );

      const initialStatus = validated.submitImmediately ? 'PENDING_APPROVAL' : 'DRAFT';
      const transferNumber = this.generateTransferNumber();

      const created = await tx.inventoryTransfer.create({
        data: {
          companyId,
          transferNumber,
          sourceWarehouseId,
          destinationWarehouseId,
          status: initialStatus,
          priority: validated.priority,
          reason: validated.reason ?? null,
          notes: validated.notes ?? null,
          expectedDispatchDate: validated.expectedShipDate
            ? new Date(validated.expectedShipDate)
            : null,
          expectedReceiptDate: validated.expectedArrivalDate
            ? new Date(validated.expectedArrivalDate)
            : null,
          requestedByEmployeeId: requesterId,
          submittedAt: validated.submitImmediately ? new Date() : null,
          idempotencyKey: validated.idempotencyKey ?? null,
          items: {
            create: lineCreations,
          },
        },
        include: {
          items: {
            include: {
              inventoryItem: { select: { id: true, inventoryCode: true } },
              productVariant: { select: { id: true, sku: true, variantName: true } },
              uom: { select: { id: true, code: true, name: true } },
            },
          },
          sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
          destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: created.id,
          fromStatus: null,
          toStatus: 'DRAFT',
          action: 'CREATE_DRAFT',
          actorEmployeeId: requesterId,
          comments: validated.reason ?? 'Transfer draft created',
        },
        tx
      );

      if (validated.submitImmediately) {
        await transferAuditService.recordStatusChange(
          {
            transferId: created.id,
            fromStatus: 'DRAFT',
            toStatus: 'PENDING_APPROVAL',
            action: 'SUBMIT',
            actorEmployeeId: requesterId,
            comments: 'Submitted immediately upon creation',
          },
          tx
        );
      }

      return created;
    };

    if (externalTx) {
      return await executeCreate(externalTx);
    }

    return await prisma.$transaction(executeCreate);
  }

  /**
   * Updates an unsubmitted DRAFT transfer request.
   */
  async updateDraft(
    input: UpdateTransferDraftInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = UpdateTransferDraftSchema.parse(input);
    const transferId = BigInt(validated.transferId);
    const companyId = BigInt(validated.companyId);

    const executeUpdate = async (tx: Prisma.TransactionClient) => {
      const existing = await tx.inventoryTransfer.findFirst({
        where: { id: transferId, companyId },
        include: { items: true },
      });

      if (!existing) {
        throw new Error(`Transfer #${transferId.toString()} not found.`);
      }

      if (existing.status !== 'DRAFT') {
        throw new Error(
          `Only DRAFT transfers can be edited. Transfer ${existing.transferNumber} is currently ${existing.status}.`
        );
      }

      const nextSourceWhId = validated.sourceWarehouseId
        ? BigInt(validated.sourceWarehouseId)
        : existing.sourceWarehouseId;
      const nextDestWhId = validated.destinationWarehouseId
        ? BigInt(validated.destinationWarehouseId)
        : existing.destinationWarehouseId;

      await this.validateWarehouses(companyId, nextSourceWhId, nextDestWhId, tx);

      if (validated.items) {
        const itemIds = validated.items.map((i) => BigInt(i.inventoryItemId));
        const uniqueItemIds = new Set(itemIds.map((id) => id.toString()));
        if (uniqueItemIds.size !== itemIds.length) {
          throw new Error('Duplicate inventory items are not allowed in the same transfer request.');
        }

        const inventoryItems = await tx.inventoryItem.findMany({
          where: { id: { in: itemIds }, companyId },
        });
        if (inventoryItems.length !== itemIds.length) {
          throw new Error('One or more inventory items were not found in this company.');
        }

        const itemById = new Map(inventoryItems.map((i) => [i.id.toString(), i]));

        await tx.inventoryTransferItem.deleteMany({
          where: { transferId: existing.id },
        });

        for (const reqLine of validated.items) {
          const invItem = itemById.get(String(reqLine.inventoryItemId))!;
          const unitCost = await this.resolveSourceUnitCost(
            companyId,
            nextSourceWhId,
            invItem.id,
            tx
          );
          await tx.inventoryTransferItem.create({
            data: {
              transferId: existing.id,
              inventoryItemId: invItem.id,
              productVariantId: invItem.productVariantId,
              uomId: BigInt(reqLine.uomId),
              quantityRequested: formatQty4(reqLine.quantityRequested),
              unitCost: formatCost4(unitCost),
              notes: reqLine.notes ?? null,
            },
          });
        }
      }

      const updated = await tx.inventoryTransfer.update({
        where: { id: existing.id },
        data: {
          sourceWarehouseId: nextSourceWhId,
          destinationWarehouseId: nextDestWhId,
          ...(validated.priority && { priority: validated.priority }),
          ...(validated.reason !== undefined && { reason: validated.reason }),
          ...(validated.notes !== undefined && { notes: validated.notes }),
          ...(validated.expectedShipDate !== undefined && {
            expectedDispatchDate: validated.expectedShipDate
              ? new Date(validated.expectedShipDate)
              : null,
          }),
          ...(validated.expectedArrivalDate !== undefined && {
            expectedReceiptDate: validated.expectedArrivalDate
              ? new Date(validated.expectedArrivalDate)
              : null,
          }),
        },
        include: {
          items: {
            include: {
              inventoryItem: { select: { id: true, inventoryCode: true } },
              productVariant: { select: { id: true, sku: true, variantName: true } },
              uom: { select: { id: true, code: true, name: true } },
            },
          },
          sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
          destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: existing.id,
          fromStatus: 'DRAFT',
          toStatus: 'DRAFT',
          action: 'UPDATE_DRAFT',
          actorEmployeeId: validated.actorEmployeeId ?? existing.requestedByEmployeeId,
          comments: 'Draft updated',
        },
        tx
      );

      return updated;
    };

    if (externalTx) {
      return await executeUpdate(externalTx);
    }

    return await prisma.$transaction(executeUpdate);
  }

  /**
   * Submits a DRAFT transfer request for approval after validating real-time available stock.
   */
  async submitTransferRequest(
    input: SubmitTransferRequestInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = SubmitTransferRequestSchema.parse(input);
    const transferId = BigInt(validated.transferId);
    const companyId = BigInt(validated.companyId);
    const actorEmployeeId = BigInt(validated.actorEmployeeId);

    const executeSubmit = async (tx: Prisma.TransactionClient) => {
      const transfer = await tx.inventoryTransfer.findFirst({
        where: { id: transferId, companyId },
        include: {
          items: {
            include: {
              inventoryItem: { select: { id: true, inventoryCode: true, status: true } },
            },
          },
        },
      });

      if (!transfer) {
        throw new Error(`Transfer #${transferId.toString()} not found.`);
      }

      if (transfer.status !== 'DRAFT') {
        throw new Error(
          `Cannot submit transfer ${transfer.transferNumber} from ${transfer.status} state. Only DRAFT transfers can be submitted.`
        );
      }

      if (transfer.items.length === 0) {
        throw new Error('Cannot submit an empty transfer request without line items.');
      }

      await this.validateWarehouses(
        companyId,
        transfer.sourceWarehouseId,
        transfer.destinationWarehouseId,
        tx
      );

      // Verify real-time available stock at source warehouse before entering approval queue
      const itemIds = transfer.items.map((i) => i.inventoryItemId);
      const stockMap = await this.getAvailableStockAtWarehouse(
        companyId,
        transfer.sourceWarehouseId,
        itemIds,
        tx
      );

      for (const line of transfer.items) {
        const availInfo = stockMap.get(line.inventoryItemId.toString());
        const availDec = toTransferDecimal(availInfo?.available ?? '0');
        const reqDec = toTransferDecimal(line.quantityRequested.toString());

        if (reqDec.greaterThan(availDec)) {
          throw new Error(
            `Insufficient available stock at source warehouse for item ${line.inventoryItem.inventoryCode}: requested ${reqDec.toFixed(4)}, available ${availDec.toFixed(4)}.`
          );
        }
      }

      const updated = await tx.inventoryTransfer.update({
        where: { id: transfer.id },
        data: {
          status: 'PENDING_APPROVAL',
          submittedAt: new Date(),
        },
        include: {
          items: {
            include: {
              inventoryItem: { select: { id: true, inventoryCode: true } },
              productVariant: { select: { id: true, sku: true, variantName: true } },
              uom: { select: { id: true, code: true, name: true } },
            },
          },
          sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
          destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: transfer.id,
          fromStatus: 'DRAFT',
          toStatus: 'PENDING_APPROVAL',
          action: 'SUBMIT',
          actorEmployeeId,
          comments: validated.notes ?? 'Submitted for approval',
        },
        tx
      );

      return updated;
    };

    if (externalTx) {
      return await executeSubmit(externalTx);
    }

    return await prisma.$transaction(executeSubmit);
  }

  /**
   * Cancels an un-dispatched transfer and releases any active stock reservations.
   */
  async cancelTransferRequest(
    input: CancelTransferRequestInput,
    externalTx?: Prisma.TransactionClient
  ) {
    return await transferCancellationService.cancelTransfer(input, externalTx);
  }

  /**
   * Closes the remaining un-dispatched balance on a partially dispatched transfer (US6: T050).
   * Releases the unfulfilled stock reservation at the source warehouse and updates quantityCancelled.
   * If all dispatched items have already been received and zero open exceptions remain,
   * transitions the transfer to COMPLETED.
   */
  async closeRemainingTransferBalance(
    input: CloseRemainingBalanceInput,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = CloseRemainingBalanceSchema.parse(input);
    const transferId = BigInt(validated.transferId);
    const companyId = BigInt(validated.companyId);
    const actorEmployeeId = BigInt(validated.actorEmployeeId);

    const executeClose = async (tx: Prisma.TransactionClient) => {
      const transfer = await tx.inventoryTransfer.findFirst({
        where: { id: transferId, companyId },
        include: {
          items: true,
          dispatches: true,
          exceptions: true,
        },
      });

      if (!transfer) {
        throw new Error(`Transfer #${transferId.toString()} not found.`);
      }

      const targetItemIds = validated.itemIds
        ? new Set(validated.itemIds.map((id) => String(id)))
        : null;

      const itemsToRelease: Array<{ inventoryItemId: bigint; quantityToRelease: string }> = [];

      for (const item of transfer.items) {
        if (targetItemIds && !targetItemIds.has(item.id.toString())) {
          continue;
        }

        const remainingToDispatch = calculateRemainingToDispatch({
          quantityApproved: item.quantityApproved.toString(),
          quantityDispatched: item.quantityDispatched.toString(),
          quantityCancelled: item.quantityCancelled.toString(),
        });

        const remDec = toTransferDecimal(remainingToDispatch);
        if (remDec.greaterThan(0)) {
          itemsToRelease.push({
            inventoryItemId: item.inventoryItemId,
            quantityToRelease: formatQty4(remDec),
          });

          const newCancelled = toTransferDecimal(item.quantityCancelled.toString()).plus(remDec);
          await tx.inventoryTransferItem.update({
            where: { id: item.id },
            data: {
              quantityCancelled: formatQty4(newCancelled),
            },
          });
        }
      }

      if (itemsToRelease.length > 0) {
        await transferReservationService.releaseQuantitiesForTransferItems(
          {
            companyId,
            transferNumber: transfer.transferNumber,
            itemsToRelease,
            reason: `Closed remaining un-dispatched balance: ${validated.closureReason}`,
            actorEmployeeId,
          },
          tx
        );
      }

      // Reload items to evaluate overall transfer state
      const refreshedItems = await tx.inventoryTransferItem.findMany({
        where: { transferId: transfer.id },
      });

      const anyRemainingToDispatch = refreshedItems.some((i) =>
        toTransferDecimal(
          calculateRemainingToDispatch({
            quantityApproved: i.quantityApproved.toString(),
            quantityDispatched: i.quantityDispatched.toString(),
            quantityCancelled: i.quantityCancelled.toString(),
          })
        ).greaterThan(0)
      );

      const anyRemainingInTransit = refreshedItems.some((i) =>
        toTransferDecimal(
          calculateRemainingInTransit({
            quantityDispatched: i.quantityDispatched.toString(),
            quantityReceivedGood: i.quantityReceivedGood.toString(),
            quantityReceivedDamaged: i.quantityReceivedDamaged.toString(),
            quantityReconciledLoss: i.quantityReconciledLoss.toString(),
          })
        ).greaterThan(0)
      );

      const anyOpenExceptions = transfer.exceptions.some(
        (ex) =>
          ex.status === 'OPEN' ||
          ex.status === 'UNDER_INVESTIGATION' ||
          ex.status === 'RESOLUTION_PROPOSED'
      );

      let nextStatus = transfer.status;
      let completedAt = transfer.completedAt;

      if (!anyRemainingToDispatch) {
        if (!anyRemainingInTransit && !anyOpenExceptions) {
          nextStatus = 'COMPLETED';
          completedAt = new Date();
        } else if (anyOpenExceptions) {
          nextStatus = 'UNDER_INVESTIGATION';
        } else if (anyRemainingInTransit) {
          const anyReceived = refreshedItems.some((i) =>
            toTransferDecimal(i.quantityReceivedGood.toString())
              .plus(toTransferDecimal(i.quantityReceivedDamaged.toString()))
              .greaterThan(0)
          );
          nextStatus = anyReceived ? 'PARTIALLY_RECEIVED' : 'IN_TRANSIT';
        }
      }

      const updated = await tx.inventoryTransfer.update({
        where: { id: transfer.id },
        data: {
          status: nextStatus,
          completedAt,
        },
        include: {
          items: true,
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: transfer.id,
          fromStatus: transfer.status as any,
          toStatus: nextStatus as any,
          action: 'CLOSE_REMAINING_BALANCE',
          actorEmployeeId,
          comments: validated.closureReason,
          metadata: {
            releasedItemsCount: itemsToRelease.length,
          },
        },
        tx
      );

      return updated;
    };

    if (externalTx) {
      return await executeClose(externalTx);
    }

    return await prisma.$transaction(executeClose);
  }

  /**
   * Fetches full details of a transfer including items, pickings, dispatches, receipts, exceptions, and timeline.
   */
  async getTransferById(companyId: string | bigint, transferId: string | bigint) {
    const compId = BigInt(companyId);
    const tId = BigInt(transferId);

    const transfer = await prisma.inventoryTransfer.findFirst({
      where: { id: tId, companyId: compId },
      include: {
        sourceWarehouse: {
          select: {
            id: true,
            warehouseCode: true,
            name: true,
            branch: { select: { id: true, name: true, branchCode: true } },
          },
        },
        destinationWarehouse: {
          select: {
            id: true,
            warehouseCode: true,
            name: true,
            branch: { select: { id: true, name: true, branchCode: true } },
          },
        },
        requestedBy: {
          select: { id: true, firstName: true, lastName: true, employeeNumber: true },
        },
        items: {
          include: {
            inventoryItem: { select: { id: true, inventoryCode: true, description: true } },
            productVariant: {
              select: {
                id: true,
                sku: true,
                variantName: true,
                product: { select: { id: true, name: true, productCode: true } },
              },
            },
            uom: { select: { id: true, code: true, name: true } },
          },
          orderBy: { id: 'asc' },
        },
        pickings: {
          include: {
            assignedPicker: {
              select: { id: true, firstName: true, lastName: true, employeeNumber: true },
            },
            items: {
              include: {
                location: { select: { id: true, locationCode: true, name: true } },
                batch: { select: { id: true, batchNumber: true, expiryDate: true } },
              },
            },
          },
          orderBy: { id: 'desc' },
        },
        dispatches: {
          include: {
            dispatchedBy: {
              select: { id: true, firstName: true, lastName: true, employeeNumber: true },
            },
            items: {
              include: {
                inventoryItem: { select: { id: true, inventoryCode: true } },
                batch: { select: { id: true, batchNumber: true } },
              },
            },
            receipts: { select: { id: true, receiptNumber: true, status: true, receivedAt: true } },
          },
          orderBy: { id: 'desc' },
        },
        receipts: {
          include: {
            receivedBy: {
              select: { id: true, firstName: true, lastName: true, employeeNumber: true },
            },
            items: {
              include: {
                inventoryItem: { select: { id: true, inventoryCode: true } },
                destinationLocation: { select: { id: true, locationCode: true, name: true } },
                damagedLocation: { select: { id: true, locationCode: true, name: true } },
                batch: { select: { id: true, batchNumber: true } },
              },
            },
          },
          orderBy: { id: 'desc' },
        },
        exceptions: {
          include: {
            assignedInvestigator: {
              select: { id: true, firstName: true, lastName: true, employeeNumber: true },
            },
            resolvedBy: {
              select: { id: true, firstName: true, lastName: true, employeeNumber: true },
            },
          },
          orderBy: { id: 'desc' },
        },
        statusHistory: {
          include: {
            actorEmployee: {
              select: { id: true, firstName: true, lastName: true, employeeNumber: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!transfer) {
      throw new Error(`Transfer #${transferId.toString()} not found.`);
    }

    return transfer;
  }

  /**
   * Lists transfers with filtering and pagination.
   */
  async listTransfers(queryInput: ListTransfersQueryInput) {
    const validated = ListTransfersQuerySchema.parse(queryInput);
    const companyId = BigInt(validated.companyId);

    const where: Prisma.InventoryTransferWhereInput = {
      companyId,
    };

    if (validated.status) {
      if (Array.isArray(validated.status)) {
        where.status = { in: validated.status as any };
      } else {
        where.status = validated.status as any;
      }
    }

    if (validated.priority) {
      where.priority = validated.priority;
    }

    if (validated.sourceWarehouseId) {
      where.sourceWarehouseId = BigInt(validated.sourceWarehouseId);
    }

    if (validated.destinationWarehouseId) {
      where.destinationWarehouseId = BigInt(validated.destinationWarehouseId);
    }

    if (validated.search?.trim()) {
      const term = validated.search.trim();
      where.OR = [
        { transferNumber: { contains: term, mode: 'insensitive' } },
        { reason: { contains: term, mode: 'insensitive' } },
        { notes: { contains: term, mode: 'insensitive' } },
      ];
    }

    if (validated.dateFrom || validated.dateTo) {
      where.createdAt = {
        ...(validated.dateFrom ? { gte: new Date(validated.dateFrom) } : {}),
        ...(validated.dateTo ? { lte: new Date(validated.dateTo) } : {}),
      };
    }

    const skip = (validated.page - 1) * validated.pageSize;

    const [total, items] = await Promise.all([
      prisma.inventoryTransfer.count({ where }),
      prisma.inventoryTransfer.findMany({
        where,
        include: {
          sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
          destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
          requestedBy: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
          items: {
            select: {
              id: true,
              inventoryItemId: true,
              quantityRequested: true,
              quantityApproved: true,
              quantityPicked: true,
              quantityDispatched: true,
              quantityReceivedGood: true,
              quantityReceivedDamaged: true,
              quantityReconciledLoss: true,
              quantityCancelled: true,
              unitCost: true,
            },
          },
          _count: {
            select: {
              dispatches: true,
              receipts: true,
              exceptions: true,
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: validated.pageSize,
      }),
    ]);

    return {
      items,
      total,
      page: validated.page,
      pageSize: validated.pageSize,
      totalPages: Math.ceil(total / validated.pageSize),
    };
  }
}

export const transferRequestService = new TransferRequestService();
