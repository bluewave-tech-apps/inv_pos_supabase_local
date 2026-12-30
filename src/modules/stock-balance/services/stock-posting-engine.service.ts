/**
 * Centralized Atomic Stock Posting Engine Service
 * Feature: 007-stock-balance-engine (T012, T023, T024, T025, T044, T049, T061, T062)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { Prisma } from '@/generated/prisma/client';
import {
  PostInventoryTransactionRequestSchema,
  ReverseTransactionRequestSchema,
  TransferReturnToSourceRequestSchema,
} from '../schemas/stock-posting.schema';
import type {
  IStockPostingEngine,
  PostInventoryTransactionRequest,
  PostInventoryTransactionResult,
  ReverseTransactionRequest,
  TransferDispatchRequest,
  TransferReceiptRequest,
  TransferReturnToSourceRequest,
  RelocateStockRequest,
  PostTransactionLineInput,
  StockStatus,
  TransactionDirection,
  InventoryTransactionType,
} from '../types/stock-balance.types';

export class StockPostingEngine implements IStockPostingEngine {
  /**
   * Execute atomic stock posting inside an isolated ACID transaction with row-level locks
   */
  async postTransaction(
    request: PostInventoryTransactionRequest,
    actorEmployeeId?: string,
    externalTx?: Prisma.TransactionClient
  ): Promise<PostInventoryTransactionResult> {
    // 1. Validate request schema
    const validated = PostInventoryTransactionRequestSchema.parse(request);

    // 2. Idempotency Check
    const rootClient = externalTx ?? prisma;
    const existingTx = await rootClient.inventoryTransaction.findUnique({
      where: { idempotencyKey: validated.idempotencyKey },
      include: {
        lines: true,
        ledgerEntries: true,
      },
    });

    if (existingTx) {
      if (existingTx.status === 'POSTED') {
        return {
          success: true,
          transactionId: existingTx.id.toString(),
          transactionNumber: existingTx.transactionNumber,
          status: existingTx.status as any,
          postedAt: existingTx.postedAt ? existingTx.postedAt.toISOString() : existingTx.createdAt.toISOString(),
          idempotentReplay: true,
          affectedBalancesCount: existingTx.lines.length,
          ledgerEntriesCount: existingTx.ledgerEntries.length,
          ledgerEntryIds: existingTx.ledgerEntries.map((e) => e.id.toString()),
        };
      }
      throw new Error(`Transaction with idempotency key ${validated.idempotencyKey} already exists in ${existingTx.status} state.`);
    }

    if (!validated.companyId) {
      throw new Error('Company context is required for stock posting.');
    }
    const companyIdBigInt = BigInt(validated.companyId);
    const warehouseIdBigInt = BigInt(validated.warehouseId);
    const destWarehouseIdBigInt = validated.destinationWarehouseId ? BigInt(validated.destinationWarehouseId) : null;
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    const txNumber = validated.transactionNumber || this.generateTransactionNumber(validated.transactionType);
    const txDate = validated.transactionDate ? new Date(validated.transactionDate) : new Date();

    // 3. Deterministic Line Sorting (to prevent deadlocks under concurrency)
    const sortedLines = [...validated.lines].sort((a, b) => {
      const keyA = `${a.warehouseId}_${a.inventoryItemId}_${a.locationId ?? ''}_${a.batchId ?? ''}_${a.stockStatus}`;
      const keyB = `${b.warehouseId}_${b.inventoryItemId}_${b.locationId ?? ''}_${b.batchId ?? ''}_${b.stockStatus}`;
      return keyA.localeCompare(keyB);
    });

    // 4. ACID Transaction with Pessimistic Row Locking
    const executePosting = async (tx: Prisma.TransactionClient): Promise<PostInventoryTransactionResult> => {
      // Block ordinary POS / Sales Issue, Purchase Receipt, Opening Balance, and manual Stock Adjustment against Virtual Transit Warehouse
      const isAuthorizedTransitExceptionAdjustment =
        validated.transactionType === 'STOCK_ADJUSTMENT' &&
        (validated.referenceType === 'INVENTORY_TRANSFER_EXCEPTION' ||
          validated.referenceType === 'TRANSFER_EXCEPTION' ||
          validated.referenceType === 'TRANSFER_RECONCILIATION');

      if (
        validated.transactionType === 'SALES_ISSUE' ||
        validated.transactionType === 'PURCHASE_RECEIPT' ||
        validated.transactionType === 'OPENING_BALANCE' ||
        (validated.transactionType === 'STOCK_ADJUSTMENT' && !isAuthorizedTransitExceptionAdjustment)
      ) {
        const involvedWhIds = Array.from(
          new Set([
            warehouseIdBigInt,
            ...(destWarehouseIdBigInt ? [destWarehouseIdBigInt] : []),
            ...sortedLines.map((l) => BigInt(l.warehouseId)),
          ])
        );
        const transitWh = await tx.warehouse.findFirst({
          where: {
            id: { in: involvedWhIds },
            OR: [
              { warehouseCode: 'WH-TRANSIT-VIRTUAL' },
              { transitWarehouseSettings: { some: {} } },
            ],
          },
          select: { warehouseCode: true },
        });
        if (transitWh) {
          throw new Error(
            `Cannot execute ${validated.transactionType} against Virtual Transit Warehouse (${transitWh.warehouseCode}).`
          );
        }
      }

      // 4a. Create Transaction Header in SUBMITTED state
      const createdTx = await tx.inventoryTransaction.create({
        data: {
          companyId: companyIdBigInt,
          warehouseId: warehouseIdBigInt,
          destinationWarehouseId: destWarehouseIdBigInt,
          transactionNumber: txNumber,
          transactionType: validated.transactionType as any,
          status: 'SUBMITTED',
          transactionDate: txDate,
          referenceType: validated.referenceType ?? null,
          referenceId: validated.referenceId ?? null,
          notes: validated.notes ?? null,
          idempotencyKey: validated.idempotencyKey,
          reversedTransactionId: validated.reversedTransactionId ? BigInt(validated.reversedTransactionId) : null,
          createdByEmployeeId: actorEmpIdBigInt,
          submittedByEmployeeId: actorEmpIdBigInt,
        },
      });

      const ledgerEntryIds: string[] = [];
      let affectedBalancesCount = 0;

      // 4b. Process each line with deterministic pessimistic locking
      for (const line of sortedLines) {
        const itemWhId = BigInt(line.warehouseId);
        const itemId = BigInt(line.inventoryItemId);
        const locId = line.locationId ? BigInt(line.locationId) : null;
        const batchId = line.batchId ? BigInt(line.batchId) : null;
        const stockStatus = (line.stockStatus || 'AVAILABLE') as StockStatus;
        const lineQty = new Decimal(line.quantity);
        const unitCost = line.unitCost ? new Decimal(line.unitCost) : null;

        // Ensure stock_balances record exists
        await tx.$executeRaw`
          INSERT INTO stock_balances (
            company_id, inventory_item_id, warehouse_id, location_id, batch_id, 
            stock_status, quantity_on_hand, quantity_reserved, is_negative_override, 
            version, created_at, updated_at
          )
          VALUES (
            ${companyIdBigInt}, ${itemId}, ${itemWhId}, ${locId}, ${batchId}, 
            ${stockStatus}::"StockStatus", 0.0000, 0.0000, ${validated.allowNegativeOverride}, 
            1, now(), now()
          )
          ON CONFLICT (company_id, inventory_item_id, warehouse_id, location_id, batch_id, stock_status) 
          DO NOTHING
        `;

        // Pessimistic Row-Level Lock (SELECT ... FOR UPDATE)
        const lockedRows: any[] = await tx.$queryRaw`
          SELECT id, quantity_on_hand, quantity_reserved, is_negative_override, version 
          FROM stock_balances 
          WHERE company_id = ${companyIdBigInt}
            AND inventory_item_id = ${itemId}
            AND warehouse_id = ${itemWhId}
            AND location_id IS NOT DISTINCT FROM ${locId}
            AND batch_id IS NOT DISTINCT FROM ${batchId}
            AND stock_status = ${stockStatus}::"StockStatus"
          FOR UPDATE
        `;

        if (!lockedRows || lockedRows.length === 0) {
          throw new Error(`Failed to acquire lock on stock balance for item ${line.inventoryItemId}`);
        }

        const balanceRow = lockedRows[0];
        const currentOnHand = new Decimal(balanceRow.quantity_on_hand.toString());
        let newOnHand: Decimal;

        if (line.direction === 'IN') {
          newOnHand = currentOnHand.plus(lineQty);
        } else {
          newOnHand = currentOnHand.minus(lineQty);
          const overrideAllowed = validated.allowNegativeOverride || balanceRow.is_negative_override;

          if (newOnHand.isNegative() && !overrideAllowed) {
            throw new Error(
              `Insufficient stock for item ${line.inventoryItemId} at warehouse ${line.warehouseId}: requested ${lineQty.toFixed(4)}, available on hand ${currentOnHand.toFixed(4)}`
            );
          }
        }

        // 4c. Update stock_balances
        await tx.$executeRaw`
          UPDATE stock_balances
          SET quantity_on_hand = ${newOnHand.toFixed(4)}::numeric,
              is_negative_override = ${validated.allowNegativeOverride || balanceRow.is_negative_override},
              version = version + 1,
              updated_at = now()
          WHERE id = ${balanceRow.id}
        `;
        affectedBalancesCount++;

        // 4d. Create Transaction Line
        const txLine = await tx.inventoryTransactionLine.create({
          data: {
            transactionId: createdTx.id,
            inventoryItemId: itemId,
            warehouseId: itemWhId,
            locationId: locId,
            batchId: batchId,
            stockStatus: stockStatus as any,
            quantity: new Prisma.Decimal(lineQty.toFixed(4)),
            direction: line.direction as any,
            unitCost: unitCost ? new Prisma.Decimal(unitCost.toFixed(4)) : null,
            notes: line.notes ?? null,
          },
        });

        // 4e. Record Immutable Inventory Ledger Entry
        const qtyIn = line.direction === 'IN' ? lineQty : new Decimal(0);
        const qtyOut = line.direction === 'OUT' ? lineQty : new Decimal(0);

        const ledgerEntry = await tx.inventoryLedgerEntry.create({
          data: {
            companyId: companyIdBigInt,
            transactionId: createdTx.id,
            transactionLineId: txLine.id,
            inventoryItemId: itemId,
            warehouseId: itemWhId,
            locationId: locId,
            batchId: batchId,
            stockStatus: stockStatus as any,
            direction: line.direction as any,
            quantityIn: new Prisma.Decimal(qtyIn.toFixed(4)),
            quantityOut: new Prisma.Decimal(qtyOut.toFixed(4)),
            quantityBefore: new Prisma.Decimal(currentOnHand.toFixed(4)),
            quantityAfter: new Prisma.Decimal(newOnHand.toFixed(4)),
            unitCost: unitCost ? new Prisma.Decimal(unitCost.toFixed(4)) : null,
            transactionDate: txDate,
          },
        });
        ledgerEntryIds.push(ledgerEntry.id.toString());

        // 4f. Handle Serial Numbers tracking (if provided)
        if (line.serialNumbers && line.serialNumbers.length > 0) {
          for (const sn of line.serialNumbers) {
            const serialRecord = await tx.inventorySerialNumber.findFirst({
              where: {
                companyId: companyIdBigInt,
                inventoryItemId: itemId,
                serialNumber: sn,
              },
            });

            if (serialRecord) {
              await tx.inventoryTransactionLineSerial.create({
                data: {
                  transactionLineId: txLine.id,
                  serialNumberId: serialRecord.id,
                },
              });

              // Transition serial status
              const targetStatus = line.direction === 'IN' ? 'IN_STOCK' : 'ISSUED';
              await tx.inventorySerialNumber.update({
                where: { id: serialRecord.id },
                data: {
                  status: targetStatus,
                  issuedAt: targetStatus === 'ISSUED' ? new Date() : serialRecord.issuedAt,
                  lastScannedByEmployeeId: actorEmpIdBigInt,
                },
              });
            }
          }
        }
      }

      // 4g. Mark Transaction Header as POSTED
      const postedAt = new Date();
      await tx.inventoryTransaction.update({
        where: { id: createdTx.id },
        data: {
          status: 'POSTED',
          postedAt,
          postedByEmployeeId: actorEmpIdBigInt,
        },
      });

      // 4h. Security Audit Logging for Sensitive Adjustments & Overrides (US10 / T068)
      if (
        validated.allowNegativeOverride ||
        validated.transactionType === 'STOCK_RECONCILIATION' ||
        validated.transactionType === 'INVENTORY_REVERSAL'
      ) {
        await tx.securityAuditLog.create({
          data: {
            actorEmployeeId: actorEmpIdBigInt,
            eventType: validated.allowNegativeOverride
              ? 'INVENTORY_NEGATIVE_OVERRIDE'
              : `INVENTORY_${validated.transactionType}`,
            targetEntityType: 'INVENTORY_TRANSACTION',
            targetEntityId: createdTx.id.toString(),
            reason: validated.negativeOverrideReason || validated.notes || null,
            newValues: {
              transactionNumber: txNumber,
              transactionType: validated.transactionType,
              linesCount: sortedLines.length,
            },
          },
        });
      }

      return {
        success: true,
        transactionId: createdTx.id.toString(),
        transactionNumber: txNumber,
        status: 'POSTED',
        postedAt: postedAt.toISOString(),
        idempotentReplay: false,
        affectedBalancesCount,
        ledgerEntriesCount: ledgerEntryIds.length,
        ledgerEntryIds,
      };
    };

    if (externalTx) {
      return await executePosting(externalTx);
    }
    return await prisma.$transaction(async (tx) => executePosting(tx));
  }

  /**
   * Execute two-step inter-warehouse transfer dispatch (US6 / T044)
   * Deducts available stock from origin and stages it into destination IN_TRANSIT
   */
  async postTransferDispatch(
    request: TransferDispatchRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult> {
    const lines: PostTransactionLineInput[] = [];

    for (const l of request.lines) {
      // Origin warehouse: deduct available stock
      lines.push({
        inventoryItemId: l.inventoryItemId,
        warehouseId: request.originWarehouseId,
        locationId: l.originLocationId,
        batchId: l.batchId,
        stockStatus: 'AVAILABLE',
        quantity: l.quantity,
        direction: 'OUT',
        notes: l.notes || `Dispatched to warehouse #${request.destinationWarehouseId}`,
        serialNumbers: l.serialNumbers,
      });

      // Destination warehouse: stage into IN_TRANSIT
      lines.push({
        inventoryItemId: l.inventoryItemId,
        warehouseId: request.destinationWarehouseId,
        locationId: null,
        batchId: l.batchId,
        stockStatus: 'IN_TRANSIT',
        quantity: l.quantity,
        direction: 'IN',
        notes: l.notes || `In-transit from warehouse #${request.originWarehouseId}`,
        serialNumbers: l.serialNumbers,
      });
    }

    return await this.postTransaction(
      {
        companyId: request.companyId,
        warehouseId: request.originWarehouseId,
        destinationWarehouseId: request.destinationWarehouseId,
        transactionType: 'TRANSFER_DISPATCH',
        referenceType: request.referenceType || 'TRANSFER_ORDER',
        referenceId: request.referenceId,
        notes: request.notes,
        idempotencyKey: request.idempotencyKey,
        lines,
      },
      actorEmployeeId
    );
  }

  /**
   * Execute inter-warehouse transfer receipt with damage/shortage isolation & strict remaining-in-transit guards (US6 / T044)
   * Clears destination IN_TRANSIT stock, moves intact units to AVAILABLE, isolates damaged units to DAMAGED,
   * and writes off declared shortages from IN_TRANSIT with an immutable SecurityAuditLog record.
   */
  async postTransferReceipt(
    request: TransferReceiptRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult> {
    if (!request.lines || request.lines.length === 0) {
      throw new Error('At least one receipt line is required.');
    }

    const companyIdBigInt = BigInt(request.companyId);
    const rawDispatchRef = request.dispatchTransactionId.trim();
    const isNumericId = /^\d+$/.test(rawDispatchRef);

    return await prisma.$transaction(async (tx) => {
      const dispatchTx = await tx.inventoryTransaction.findFirst({
        where: isNumericId
          ? { companyId: companyIdBigInt, id: BigInt(rawDispatchRef) }
          : { companyId: companyIdBigInt, transactionNumber: rawDispatchRef },
        include: {
          lines: true,
          transferDispatches: {
            select: { id: true, dispatchNumber: true },
          },
        },
      });

      if (!dispatchTx) {
        throw new Error(`Dispatch transaction "${rawDispatchRef}" was not found.`);
      }

      if (dispatchTx.transactionType !== 'TRANSFER_DISPATCH') {
        throw new Error(
          `Transaction ${dispatchTx.transactionNumber} is type ${dispatchTx.transactionType}, expected TRANSFER_DISPATCH.`
        );
      }

      if (dispatchTx.status !== 'POSTED') {
        throw new Error(
          `Dispatch ${dispatchTx.transactionNumber} is in ${dispatchTx.status} status and cannot be received.`
        );
      }

      if (
        dispatchTx.referenceType === 'INVENTORY_TRANSFER_DISPATCH' ||
        dispatchTx.transferDispatches.length > 0
      ) {
        throw new Error(
          `FORMAL_TRANSFER_RECEIPT_REQUIRED: Dispatch ${dispatchTx.transactionNumber} belongs to a formal Inventory Transfer. Receive it through /inventory/transfers.`
        );
      }

      if (
        !dispatchTx.destinationWarehouseId ||
        dispatchTx.destinationWarehouseId.toString() !== request.destinationWarehouseId
      ) {
        throw new Error(
          `Destination warehouse mismatch: Dispatch ${dispatchTx.transactionNumber} targets warehouse #${dispatchTx.destinationWarehouseId?.toString() ?? 'N/A'}, not #${request.destinationWarehouseId}.`
        );
      }

      // Lock dispatch header row to serialize concurrent receipt attempts against the same dispatch
      await tx.$queryRaw`
        SELECT id FROM inventory_transactions
        WHERE id = ${dispatchTx.id}
        FOR UPDATE
      `;

      // Sum dispatched in-transit quantities per (inventoryItemId, batchId)
      const dispatchedByKey = new Map<string, Decimal>();
      for (const dl of dispatchTx.lines) {
        if (dl.stockStatus === 'IN_TRANSIT' && dl.direction === 'IN') {
          const key = `${dl.inventoryItemId.toString()}::${dl.batchId?.toString() ?? 'NONE'}`;
          const prev = dispatchedByKey.get(key) ?? new Decimal(0);
          dispatchedByKey.set(key, prev.plus(new Decimal(dl.quantity.toString())));
        }
      }

      // Sum previously cleared IN_TRANSIT quantities from active POSTED receipts or recalls (ignoring REVERSED/CANCELLED)
      const priorReceipts = await tx.inventoryTransaction.findMany({
        where: {
          companyId: companyIdBigInt,
          transactionType: 'TRANSFER_RECEIPT',
          status: 'POSTED',
          referenceType: { in: ['TRANSFER_DISPATCH', 'TRANSFER_DISPATCH_RECALL'] },
          referenceId: dispatchTx.transactionNumber,
        },
        include: {
          lines: true,
        },
      });

      const clearedByKey = new Map<string, Decimal>();
      for (const rcv of priorReceipts) {
        for (const rl of rcv.lines) {
          if (rl.stockStatus === 'IN_TRANSIT' && rl.direction === 'OUT') {
            const key = `${rl.inventoryItemId.toString()}::${rl.batchId?.toString() ?? 'NONE'}`;
            const prev = clearedByKey.get(key) ?? new Decimal(0);
            clearedByKey.set(key, prev.plus(new Decimal(rl.quantity.toString())));
          }
        }
      }

      const lines: PostTransactionLineInput[] = [];
      const seenKeys = new Set<string>();
      const shortageAuditItems: Array<{
        inventoryItemId: string;
        batchId: string | null;
        quantityShortage: string;
        shortageNotes: string;
      }> = [];

      for (const l of request.lines) {
        const lineKey = `${l.inventoryItemId}::${l.batchId ?? 'NONE'}`;
        if (seenKeys.has(lineKey)) {
          throw new Error(
            `Duplicate receipt line for item #${l.inventoryItemId}. Combine quantities into a single line.`
          );
        }
        seenKeys.add(lineKey);

        const dispatchedQty = dispatchedByKey.get(lineKey) ?? new Decimal(0);
        if (dispatchedQty.lte(0)) {
          throw new Error(
            `Item #${l.inventoryItemId} is not present on dispatch ${dispatchTx.transactionNumber}.`
          );
        }

        const intactQty = new Decimal(l.quantityReceivedIntact || '0');
        const damagedQty = new Decimal(l.quantityDamaged || '0');
        const shortageQty = new Decimal(l.quantityShortage || '0');

        if (intactQty.isNegative() || damagedQty.isNegative() || shortageQty.isNegative()) {
          throw new Error('Receipt quantities cannot be negative.');
        }

        const totalTransitToClear = intactQty.plus(damagedQty).plus(shortageQty);
        if (totalTransitToClear.lte(0)) {
          throw new Error(
            `Line for item #${l.inventoryItemId} must specify a positive intact, damaged, or shortage quantity.`
          );
        }

        const previouslyCleared = clearedByKey.get(lineKey) ?? new Decimal(0);
        const remainingInTransit = Decimal.max(0, dispatchedQty.minus(previouslyCleared));

        if (totalTransitToClear.greaterThan(remainingInTransit)) {
          throw new Error(
            `Over-receipt blocked for item #${l.inventoryItemId}: attempting to clear ${totalTransitToClear.toFixed(4)} units, but only ${remainingInTransit.toFixed(4)} remain in transit on ${dispatchTx.transactionNumber}.`
          );
        }

        if (damagedQty.greaterThan(0) && (!l.damageNotes || l.damageNotes.trim().length < 3)) {
          throw new Error(
            `Damage notes (minimum 3 characters) are required for item #${l.inventoryItemId} when damaged quantity is greater than 0.`
          );
        }

        if (shortageQty.greaterThan(0) && (!l.shortageNotes || l.shortageNotes.trim().length < 3)) {
          throw new Error(
            `Shortage notes (minimum 3 characters) are required for item #${l.inventoryItemId} when shortage quantity is greater than 0.`
          );
        }

        const clearNote =
          shortageQty.greaterThan(0)
            ? `Cleared from in-transit (Shortage ${shortageQty.toFixed(4)}: ${l.shortageNotes!.trim()})`
            : `Cleared from in-transit`;

        // Deduct total (intact + damaged + shortage) from destination IN_TRANSIT
        lines.push({
          inventoryItemId: l.inventoryItemId,
          warehouseId: request.destinationWarehouseId,
          locationId: null,
          batchId: l.batchId,
          stockStatus: 'IN_TRANSIT',
          quantity: totalTransitToClear.toFixed(4),
          direction: 'OUT',
          notes: clearNote,
          serialNumbers: l.serialNumbers,
        });

        if (intactQty.greaterThan(0)) {
          // Add intact stock to destination AVAILABLE
          lines.push({
            inventoryItemId: l.inventoryItemId,
            warehouseId: request.destinationWarehouseId,
            locationId: l.destinationLocationId,
            batchId: l.batchId,
            stockStatus: 'AVAILABLE',
            quantity: intactQty.toFixed(4),
            direction: 'IN',
            notes: `Received intact from ${dispatchTx.transactionNumber}`,
            serialNumbers: l.serialNumbers,
          });
        }

        if (damagedQty.greaterThan(0)) {
          // Isolate damaged stock in destination DAMAGED (prefer dedicated damaged/quarantine bin if chosen)
          lines.push({
            inventoryItemId: l.inventoryItemId,
            warehouseId: request.destinationWarehouseId,
            locationId: l.damagedLocationId ?? l.destinationLocationId,
            batchId: l.batchId,
            stockStatus: 'DAMAGED',
            quantity: damagedQty.toFixed(4),
            direction: 'IN',
            notes: `[DAMAGED] ${l.damageNotes!.trim()}`,
            serialNumbers: l.serialNumbers,
          });
        }

        if (shortageQty.greaterThan(0)) {
          shortageAuditItems.push({
            inventoryItemId: l.inventoryItemId,
            batchId: l.batchId ?? null,
            quantityShortage: shortageQty.toFixed(4),
            shortageNotes: l.shortageNotes!.trim(),
          });
        }
      }

      const result = await this.postTransaction(
        {
          companyId: request.companyId,
          warehouseId: request.destinationWarehouseId,
          transactionType: 'TRANSFER_RECEIPT',
          referenceType: 'TRANSFER_DISPATCH',
          referenceId: dispatchTx.transactionNumber,
          notes: request.notes,
          idempotencyKey: request.idempotencyKey,
          lines,
        },
        actorEmployeeId,
        tx
      );

      if (shortageAuditItems.length > 0 && !result.idempotentReplay) {
        await tx.securityAuditLog.create({
          data: {
            actorEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
            eventType: 'TRANSFER_RECEIPT_SHORTAGE_WRITEOFF',
            targetEntityType: 'INVENTORY_TRANSACTION',
            targetEntityId: result.transactionId,
            reason: shortageAuditItems
              .map((s) => `Item #${s.inventoryItemId} (-${s.quantityShortage}): ${s.shortageNotes}`)
              .join('; '),
            newValues: {
              dispatchTransactionId: dispatchTx.id.toString(),
              dispatchTransactionNumber: dispatchTx.transactionNumber,
              receiptTransactionNumber: result.transactionNumber,
              destinationWarehouseId: request.destinationWarehouseId,
              shortages: shortageAuditItems,
            },
          },
        });
      }

      return result;
    });
  }

  /**
   * Recall 100% of remaining IN_TRANSIT stock from a standalone (007) TRANSFER_DISPATCH back to origin AVAILABLE bins.
   * Preserves FR-029 immutability on original dispatch while creating an auditable TRANSFER_RECEIPT (TRANSFER_DISPATCH_RECALL).
   */
  async postTransferReturnToSource(
    request: TransferReturnToSourceRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult> {
    const validated = TransferReturnToSourceRequestSchema.parse(request);
    if (!validated.companyId) {
      throw new Error('Company context is required for stock posting.');
    }
    const companyIdBigInt = BigInt(validated.companyId);
    const rawDispatchRef = validated.dispatchTransactionId.trim();
    const isNumericId = /^\d+$/.test(rawDispatchRef);

    return await prisma.$transaction(async (tx) => {
      // Idempotency check before remaining-in-transit calculation so retries succeed cleanly
      const existingByKey = await tx.inventoryTransaction.findUnique({
        where: { idempotencyKey: validated.idempotencyKey },
        include: {
          lines: true,
          ledgerEntries: true,
        },
      });

      if (existingByKey) {
        if (existingByKey.status === 'POSTED') {
          return {
            success: true,
            transactionId: existingByKey.id.toString(),
            transactionNumber: existingByKey.transactionNumber,
            status: existingByKey.status as any,
            postedAt: existingByKey.postedAt
              ? existingByKey.postedAt.toISOString()
              : existingByKey.createdAt.toISOString(),
            idempotentReplay: true,
            affectedBalancesCount: existingByKey.lines.length,
            ledgerEntriesCount: existingByKey.ledgerEntries.length,
            ledgerEntryIds: existingByKey.ledgerEntries.map((e) => e.id.toString()),
          };
        }
        throw new Error(
          `Transaction with idempotency key ${validated.idempotencyKey} already exists in ${existingByKey.status} state.`
        );
      }

      const dispatchTx = await tx.inventoryTransaction.findFirst({
        where: isNumericId
          ? { companyId: companyIdBigInt, id: BigInt(rawDispatchRef) }
          : { companyId: companyIdBigInt, transactionNumber: rawDispatchRef },
        include: {
          lines: true,
          transferDispatches: {
            select: { id: true, transferId: true, dispatchNumber: true },
          },
        },
      });

      if (!dispatchTx) {
        throw new Error(`Dispatch transaction "${rawDispatchRef}" was not found.`);
      }

      if (dispatchTx.transactionType !== 'TRANSFER_DISPATCH') {
        throw new Error(
          `Transaction ${dispatchTx.transactionNumber} is type ${dispatchTx.transactionType}, expected TRANSFER_DISPATCH.`
        );
      }

      if (dispatchTx.status !== 'POSTED') {
        throw new Error(
          `Dispatch ${dispatchTx.transactionNumber} is in ${dispatchTx.status} status and cannot be recalled.`
        );
      }

      if (!dispatchTx.destinationWarehouseId) {
        throw new Error(
          `Dispatch ${dispatchTx.transactionNumber} has no destination warehouse configured.`
        );
      }

      // FR-029: Formal 011 Inventory Transfers must use the formal Transfer Exception Reconciliation workflow
      if (
        dispatchTx.referenceType === 'INVENTORY_TRANSFER_DISPATCH' ||
        dispatchTx.transferDispatches.length > 0
      ) {
        throw new Error(
          `FORMAL_TRANSFER_RECALL_FORBIDDEN: Posted formal transfer dispatch (${dispatchTx.transactionNumber}) is managed by the Inventory Transfers workflow. Use formal receiving or transfer exception reconciliation (/inventory/transfers).`
        );
      }

      // Lock dispatch header row to serialize concurrent receipts / recalls
      await tx.$queryRaw`
        SELECT id FROM inventory_transactions
        WHERE id = ${dispatchTx.id}
        FOR UPDATE
      `;

      // Sum dispatched IN_TRANSIT quantities per (inventoryItemId, batchId)
      const dispatchedByKey = new Map<
        string,
        { inventoryItemId: string; batchId: string | null; qty: Decimal }
      >();
      for (const dl of dispatchTx.lines) {
        if (dl.stockStatus === 'IN_TRANSIT' && dl.direction === 'IN') {
          const key = `${dl.inventoryItemId.toString()}::${dl.batchId?.toString() ?? 'NONE'}`;
          const prev = dispatchedByKey.get(key);
          const lineQty = new Decimal(dl.quantity.toString());
          if (prev) {
            prev.qty = prev.qty.plus(lineQty);
          } else {
            dispatchedByKey.set(key, {
              inventoryItemId: dl.inventoryItemId.toString(),
              batchId: dl.batchId?.toString() ?? null,
              qty: lineQty,
            });
          }
        }
      }

      // Sum previously cleared IN_TRANSIT quantities (prior receipts + any prior recall)
      const priorReceipts = await tx.inventoryTransaction.findMany({
        where: {
          companyId: companyIdBigInt,
          transactionType: 'TRANSFER_RECEIPT',
          status: 'POSTED',
          referenceType: { in: ['TRANSFER_DISPATCH', 'TRANSFER_DISPATCH_RECALL'] },
          referenceId: dispatchTx.transactionNumber,
        },
        include: {
          lines: true,
        },
      });

      const clearedByKey = new Map<string, Decimal>();
      for (const rcv of priorReceipts) {
        for (const rl of rcv.lines) {
          if (rl.stockStatus === 'IN_TRANSIT' && rl.direction === 'OUT') {
            const key = `${rl.inventoryItemId.toString()}::${rl.batchId?.toString() ?? 'NONE'}`;
            const prev = clearedByKey.get(key) ?? new Decimal(0);
            clearedByKey.set(key, prev.plus(new Decimal(rl.quantity.toString())));
          }
        }
      }

      // Collect origin AVAILABLE OUT lines per (inventoryItemId, batchId) to restore original source bins
      const originLinesByKey = new Map<
        string,
        Array<{ locationId: string | null; qty: Decimal; unitCost: string | null }>
      >();
      for (const dl of dispatchTx.lines) {
        if (
          dl.warehouseId === dispatchTx.warehouseId &&
          dl.stockStatus === 'AVAILABLE' &&
          dl.direction === 'OUT'
        ) {
          const key = `${dl.inventoryItemId.toString()}::${dl.batchId?.toString() ?? 'NONE'}`;
          const arr = originLinesByKey.get(key) ?? [];
          arr.push({
            locationId: dl.locationId ? dl.locationId.toString() : null,
            qty: new Decimal(dl.quantity.toString()),
            unitCost: dl.unitCost ? dl.unitCost.toString() : null,
          });
          originLinesByKey.set(key, arr);
        }
      }

      const lines: PostTransactionLineInput[] = [];
      const recalledLines: Array<{
        inventoryItemId: string;
        batchId: string | null;
        originLocationId: string | null;
        quantity: string;
      }> = [];

      for (const [key, disp] of dispatchedByKey.entries()) {
        const previouslyCleared = clearedByKey.get(key) ?? new Decimal(0);
        const remainingInTransit = Decimal.max(0, disp.qty.minus(previouslyCleared));
        if (remainingInTransit.lte(0)) continue;

        // Clear remaining IN_TRANSIT at destination
        lines.push({
          inventoryItemId: disp.inventoryItemId,
          warehouseId: dispatchTx.destinationWarehouseId.toString(),
          locationId: null,
          batchId: disp.batchId,
          stockStatus: 'IN_TRANSIT',
          quantity: remainingInTransit.toFixed(4),
          direction: 'OUT',
          notes: `Recalled to origin warehouse (#${dispatchTx.warehouseId.toString()}): ${validated.recallReason}`,
        });

        // Allocate remaining quantity back across original source bins deterministically
        let toAllocate = remainingInTransit;
        const originLines = originLinesByKey.get(key) ?? [];

        for (const orig of originLines) {
          if (toAllocate.lte(0)) break;
          const allocQty = Decimal.min(toAllocate, orig.qty);
          if (allocQty.lte(0)) continue;

          lines.push({
            inventoryItemId: disp.inventoryItemId,
            warehouseId: dispatchTx.warehouseId.toString(),
            locationId: orig.locationId,
            batchId: disp.batchId,
            stockStatus: 'AVAILABLE',
            quantity: allocQty.toFixed(4),
            direction: 'IN',
            unitCost: orig.unitCost,
            notes: `Returned to source from ${dispatchTx.transactionNumber}: ${validated.recallReason}`,
          });

          recalledLines.push({
            inventoryItemId: disp.inventoryItemId,
            batchId: disp.batchId,
            originLocationId: orig.locationId,
            quantity: allocQty.toFixed(4),
          });

          toAllocate = toAllocate.minus(allocQty);
        }

        // Fallback if any legacy dispatch lacked matching origin AVAILABLE OUT lines
        if (toAllocate.gt(0)) {
          lines.push({
            inventoryItemId: disp.inventoryItemId,
            warehouseId: dispatchTx.warehouseId.toString(),
            locationId: null,
            batchId: disp.batchId,
            stockStatus: 'AVAILABLE',
            quantity: toAllocate.toFixed(4),
            direction: 'IN',
            notes: `Returned to source from ${dispatchTx.transactionNumber}: ${validated.recallReason}`,
          });

          recalledLines.push({
            inventoryItemId: disp.inventoryItemId,
            batchId: disp.batchId,
            originLocationId: null,
            quantity: toAllocate.toFixed(4),
          });
        }
      }

      if (lines.length === 0) {
        throw new Error(
          `Dispatch ${dispatchTx.transactionNumber} has no remaining in-transit stock to recall.`
        );
      }

      const result = await this.postTransaction(
        {
          companyId: validated.companyId,
          warehouseId: dispatchTx.warehouseId.toString(),
          destinationWarehouseId: dispatchTx.destinationWarehouseId.toString(),
          transactionType: 'TRANSFER_RECEIPT',
          referenceType: 'TRANSFER_DISPATCH_RECALL',
          referenceId: dispatchTx.transactionNumber,
          notes: `[RECALL TO SOURCE] ${validated.recallReason}`,
          idempotencyKey: validated.idempotencyKey,
          lines,
        },
        actorEmployeeId,
        tx
      );

      if (!result.idempotentReplay) {
        await tx.securityAuditLog.create({
          data: {
            actorEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
            eventType: 'TRANSFER_DISPATCH_RECALLED_TO_SOURCE',
            targetEntityType: 'INVENTORY_TRANSACTION',
            targetEntityId: result.transactionId,
            reason: validated.recallReason,
            newValues: {
              dispatchTransactionId: dispatchTx.id.toString(),
              dispatchTransactionNumber: dispatchTx.transactionNumber,
              recallTransactionNumber: result.transactionNumber,
              originWarehouseId: dispatchTx.warehouseId.toString(),
              destinationWarehouseId: dispatchTx.destinationWarehouseId.toString(),
              recalledLines,
            },
          },
        });
      }

      return result;
    });
  }

  /**
   * Execute bin-to-bin relocation within a warehouse (US9 / T061)
   */
  async postRelocation(
    request: RelocateStockRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult> {
    const status = request.stockStatus || 'AVAILABLE';
    return await this.postTransaction(
      {
        companyId: request.companyId,
        warehouseId: request.warehouseId,
        transactionType: 'STOCK_ADJUSTMENT',
        referenceType: 'BIN_RELOCATION',
        notes:
          request.notes ||
          `Bin relocation from location #${request.sourceLocationId} to #${request.destinationLocationId}`,
        idempotencyKey: request.idempotencyKey,
        lines: [
          {
            inventoryItemId: request.inventoryItemId,
            warehouseId: request.warehouseId,
            locationId: request.sourceLocationId,
            batchId: request.batchId,
            stockStatus: status,
            quantity: request.quantity,
            direction: 'OUT',
            notes: `Relocated to location #${request.destinationLocationId}`,
            serialNumbers: request.serialNumbers,
          },
          {
            inventoryItemId: request.inventoryItemId,
            warehouseId: request.warehouseId,
            locationId: request.destinationLocationId,
            batchId: request.batchId,
            stockStatus: status,
            quantity: request.quantity,
            direction: 'IN',
            notes: `Relocated from location #${request.sourceLocationId}`,
            serialNumbers: request.serialNumbers,
          },
        ],
      },
      actorEmployeeId
    );
  }

  /**
   * Reverse an existing posted transaction via an auditable mirror transaction (US7)
   */
  async reverseTransaction(
    request: ReverseTransactionRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult> {
    const validated = ReverseTransactionRequestSchema.parse(request);
    const txIdBigInt = BigInt(validated.transactionId);

    const originalTx = await prisma.inventoryTransaction.findUnique({
      where: { id: txIdBigInt },
      include: {
        lines: true,
      },
    });

    if (!originalTx) {
      throw new Error(`Transaction with ID ${validated.transactionId} not found.`);
    }

    if (originalTx.status !== 'POSTED') {
      throw new Error(`Only transactions in POSTED status can be reversed. Current status: ${originalTx.status}`);
    }

    if (
      originalTx.transactionType === 'TRANSFER_DISPATCH' ||
      originalTx.transactionType === 'TRANSFER_RECEIPT'
    ) {
      throw new Error(
        `TRANSFER_REVERSAL_FORBIDDEN: Posted ${originalTx.transactionType} documents (${originalTx.transactionNumber}) cannot be reversed directly. Use formal receiving or transfer exception reconciliation workflows.`
      );
    }

    if (originalTx.transactionType === 'INVENTORY_REVERSAL' || originalTx.reversedTransactionId) {
      throw new Error(`Transaction ${originalTx.transactionNumber} is already a reversal transaction.`);
    }

    // Check if a reversal document has already been created for this transaction
    const existingReversal = await prisma.inventoryTransaction.findFirst({
      where: { reversedTransactionId: txIdBigInt },
    });

    if (existingReversal) {
      throw new Error(`Transaction ${originalTx.transactionNumber} has already been reversed by ${existingReversal.transactionNumber}.`);
    }

    // Construct inverse mirror lines
    const inverseLines = originalTx.lines.map((l) => ({
      inventoryItemId: l.inventoryItemId.toString(),
      warehouseId: l.warehouseId.toString(),
      locationId: l.locationId ? l.locationId.toString() : null,
      batchId: l.batchId ? l.batchId.toString() : null,
      stockStatus: l.stockStatus as StockStatus,
      quantity: l.quantity.toString(),
      direction: (l.direction === 'IN' ? 'OUT' : 'IN') as TransactionDirection,
      unitCost: l.unitCost ? l.unitCost.toString() : null,
      notes: `Reversal of line ${l.id} from ${originalTx.transactionNumber}: ${validated.reversalReason}`,
    }));

    const reversalRequest: PostInventoryTransactionRequest = {
      companyId: originalTx.companyId.toString(),
      warehouseId: originalTx.warehouseId.toString(),
      destinationWarehouseId: originalTx.destinationWarehouseId ? originalTx.destinationWarehouseId.toString() : null,
      transactionType: 'INVENTORY_REVERSAL',
      referenceType: 'INVENTORY_TRANSACTION',
      referenceId: originalTx.transactionNumber,
      notes: `Compensatory Reversal: ${validated.reversalReason}`,
      idempotencyKey: validated.idempotencyKey,
      reversedTransactionId: originalTx.id.toString(),
      lines: inverseLines,
    };

    const reversalResult = await this.postTransaction(reversalRequest, actorEmployeeId);

    // Mark original transaction as REVERSED
    await prisma.inventoryTransaction.update({
      where: { id: originalTx.id },
      data: {
        status: 'REVERSED',
      },
    });

    return reversalResult;
  }

  private generateTransactionNumber(type: InventoryTransactionType): string {
    const prefixes: Record<InventoryTransactionType, string> = {
      OPENING_BALANCE: 'OB',
      PURCHASE_RECEIPT: 'PR',
      SALES_ISSUE: 'SI',
      SALES_RETURN: 'SR',
      PURCHASE_RETURN: 'PRN',
      STOCK_ADJUSTMENT: 'ADJ',
      TRANSFER_DISPATCH: 'TD',
      TRANSFER_RECEIPT: 'TR',
      INVENTORY_REVERSAL: 'REV',
      STOCK_RECONCILIATION: 'REC',
      STATUS_TRANSFER: 'ST',
    };
    const prefix = prefixes[type] || 'TX';
    const timestamp = Date.now().toString().slice(-8);
    const rand = Math.floor(Math.random() * 900 + 100);
    return `${prefix}-${timestamp}-${rand}`;
  }
}

export const stockPostingEngine = new StockPostingEngine();
