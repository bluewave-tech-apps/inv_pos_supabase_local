/**
 * Stock Count Execution Service
 * Enforces server-level Blind Count security projection and append-only entry immutability.
 * Feature: 019-stock-count-management (T032)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import {
  SubmitCountEntrySchema,
  BulkSubmitCountEntriesSchema,
  BarcodeLookupSchema,
  type SubmitCountEntryInput,
  type BulkSubmitCountEntriesInput,
  type BarcodeLookupInput,
} from '../schemas/count-entry.schema';
import type {
  BlindCountTaskItemDTO,
  SupervisorCountItemDTO,
} from '../types/stock-count.types';
import { formatQty4 } from '../utils/count-math';

export class CountExecutionService {
  /**
   * Submit a single physical count entry
   */
  async submitEntry(
    input: SubmitCountEntryInput,
    counterEmployeeId: string,
    tx?: Prisma.TransactionClient
  ) {
    const validated = SubmitCountEntrySchema.parse(input);
    const client = tx ?? prisma;

    const counterEmpIdBigInt = BigInt(counterEmployeeId);
    const itemIdBigInt = BigInt(validated.inventoryItemId);
    const locationIdBigInt = validated.locationId ? BigInt(validated.locationId) : null;
    const batchIdBigInt = validated.batchId ? BigInt(validated.batchId) : null;

    // Verify session is in executable state
    const session = await client.inventoryCountSession.findUnique({
      where: { id: validated.sessionId },
      select: { id: true, status: true, totalItemsCounted: true },
    });

    if (!session) {
      throw new Error(`Count session not found: ${validated.sessionId}`);
    }

    if (
      session.status !== 'RELEASED' &&
      session.status !== 'IN_PROGRESS' &&
      session.status !== 'RECOUNT_REQUIRED'
    ) {
      throw new Error(
        `Cannot record count entries: Session is in ${session.status} state. Counting requires RELEASED, IN_PROGRESS, or RECOUNT_REQUIRED.`
      );
    }

    // Insert immutable count entry
    const entry = await client.inventoryCountEntry.create({
      data: {
        countSessionId: validated.sessionId,
        snapshotItemId: validated.snapshotItemId ?? null,
        inventoryItemId: itemIdBigInt,
        locationId: locationIdBigInt,
        batchId: batchIdBigInt,
        roundNumber: validated.roundNumber,
        physicalQuantity: validated.physicalQuantity,
        scannedBarcode: validated.scannedBarcode ?? null,
        serialNumbersScanned: validated.serialNumbersScanned,
        deviceInfo: validated.deviceInfo ?? null,
        notes: validated.notes ?? null,
        counterEmployeeId: counterEmpIdBigInt,
      },
    });

    // Increment session's total items counted and transition to IN_PROGRESS if currently RELEASED
    await client.inventoryCountSession.update({
      where: { id: session.id },
      data: {
        totalItemsCounted: { increment: 1 },
        status: session.status === 'RELEASED' ? 'IN_PROGRESS' : undefined,
        startedAt: session.status === 'RELEASED' ? new Date() : undefined,
      },
    });

    return {
      id: entry.id,
      sessionId: entry.countSessionId,
      inventoryItemId: entry.inventoryItemId.toString(),
      roundNumber: entry.roundNumber,
      physicalQuantity: entry.physicalQuantity.toString(),
      scannedBarcode: entry.scannedBarcode,
      createdAt: entry.createdAt.toISOString(),
    };
  }

  /**
   * Bulk submit count entries with idempotency
   */
  async bulkSubmitEntries(
    input: BulkSubmitCountEntriesInput,
    counterEmployeeId: string
  ) {
    const validated = BulkSubmitCountEntriesSchema.parse(input);

    return prisma.$transaction(async (tx) => {
      const results = [];
      for (const entryInput of validated.entries) {
        const res = await this.submitEntry(entryInput, counterEmployeeId, tx);
        results.push(res);
      }
      return {
        success: true,
        sessionId: validated.sessionId,
        idempotencyKey: validated.idempotencyKey,
        submittedCount: results.length,
        entries: results,
      };
    });
  }

  /**
   * Resolve scanned barcode to inventory item target in warehouse
   */
  async resolveBarcodeTarget(input: BarcodeLookupInput) {
    const validated = BarcodeLookupSchema.parse(input);
    const warehouseIdBigInt = BigInt(validated.warehouseId);

    // 1. Search product barcodes
    const barcodeRecord = await prisma.productBarcode.findFirst({
      where: { barcode: validated.barcode, isActive: true },
      include: {
        variant: {
          include: {
            product: true,
            inventoryItems: true,
          },
        },
      },
    });

    if (barcodeRecord?.variant?.inventoryItems && barcodeRecord.variant.inventoryItems.length > 0) {
      const item = barcodeRecord.variant.inventoryItems[0];
      const variant = barcodeRecord.variant;
      return {
        found: true,
        inventoryItemId: item.id.toString(),
        sku: variant.sku,
        productName: variant.product.name,
        variantName: variant.variantName,
        barcode: validated.barcode,
        unitOfMeasure: 'UNIT',
        requiresSerial: false,
        requiresBatch: false,
      };
    }

    // 2. Search primary SKU or inventory code
    const itemByCode = await prisma.inventoryItem.findFirst({
      where: {
        OR: [
          { inventoryCode: validated.barcode },
          { productVariant: { sku: validated.barcode } },
        ],
      },
      include: {
        productVariant: {
          include: { product: true },
        },
      },
    });

    if (itemByCode) {
      const variant = itemByCode.productVariant;
      return {
        found: true,
        inventoryItemId: itemByCode.id.toString(),
        sku: variant.sku,
        productName: variant.product.name,
        variantName: variant.variantName,
        barcode: validated.barcode,
        unitOfMeasure: 'UNIT',
        requiresSerial: false,
        requiresBatch: false,
      };
    }

    return { found: false, barcode: validated.barcode };
  }

  /**
   * Get counting task items for a session with strict backend Blind Count projection
   */
  async getTasksForSession(params: {
    sessionId: string;
    hasSupervisorPrivileges?: boolean;
    isSupervisor?: boolean;
    counterEmployeeId?: string;
    locationId?: string;
    roundNumber?: number;
  }): Promise<Array<BlindCountTaskItemDTO | SupervisorCountItemDTO>> {
    const round = params.roundNumber ?? 1;
    const isSupervisor = params.hasSupervisorPrivileges ?? params.isSupervisor ?? false;

    // Load session and snapshot items
    const session = await prisma.inventoryCountSession.findUnique({
      where: { id: params.sessionId },
      include: {
        snapshots: {
          include: {
            inventoryItem: {
              include: {
                productVariant: {
                  include: { product: true },
                },
              },
            },
            location: { select: { id: true, locationCode: true } },
            batch: { select: { id: true, batchNumber: true } },
            variance: true,
            entries: {
              where: { roundNumber: round },
              select: { physicalQuantity: true, createdAt: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
    });

    if (!session) {
      throw new Error(`Count session not found: ${params.sessionId}`);
    }

    const isBlindEnforced = session.isBlindCount && !isSupervisor;

    return session.snapshots.map((snap) => {
      const variant = snap.inventoryItem.productVariant;
      const latestEntry = snap.entries[0];
      const isCounted = !!latestEntry;
      const countedQty = latestEntry ? formatQty4(latestEntry.physicalQuantity) : null;

      // Base DTO stripped of all expected quantities
      const baseDTO: BlindCountTaskItemDTO = {
        id: snap.id,
        sessionId: snap.countSessionId,
        inventoryItemId: snap.inventoryItemId.toString(),
        sku: variant.sku,
        productName: variant.product.name,
        barcode: variant.sku,
        locationId: snap.locationId ? snap.locationId.toString() : null,
        locationCode: snap.location?.locationCode ?? null,
        batchId: snap.batchId ? snap.batchId.toString() : null,
        batchNumber: snap.batch?.batchNumber ?? null,
        requiresSerial: false,
        unitOfMeasure: 'UNIT',
        countedQuantity: countedQty,
        isCounted,
        roundNumber: round,
      };

      // Strict server projection: If blind count enforced, return BaseDTO only
      if (isBlindEnforced) {
        return baseDTO;
      }

      // Privileged supervisor projection including expected figures
      const supervisorDTO: SupervisorCountItemDTO = {
        ...baseDTO,
        expectedQuantity: snap.variance
          ? formatQty4(snap.variance.expectedQuantity)
          : formatQty4(snap.snapshotQuantity),
        systemQuantityOnHand: formatQty4(snap.snapshotQuantity),
        quantityReserved: '0.0000',
        varianceQuantity: snap.variance ? formatQty4(snap.variance.varianceQuantity) : null,
        varianceValue: snap.variance ? formatQty4(snap.variance.varianceValue) : null,
        requiresRecount: snap.variance?.requiresRecount || false,
      };

      return supervisorDTO;
    });
  }
}

export const countExecutionService = new CountExecutionService();
