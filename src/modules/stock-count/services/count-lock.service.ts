/**
 * Stock Count Operational Lock Service
 * Coordinates warehouse scope locks with POS checkout terminals and warehouse dispatches.
 * Feature: 019-stock-count-management (T021, T023)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import {
  EvaluateLockRequestSchema,
  EmergencyLockReleaseSchema,
  type EvaluateLockRequestInput,
  type EmergencyLockReleaseInput,
} from '../schemas/count-lock.schema';
import type {
  OperationalLockEvaluationResult,
  ActivePosLockNotificationDTO,
  StockCountLockMode,
} from '../types/stock-count.types';
import { countAuditService } from './count-audit.service';
import { NotificationService } from '@/modules/notifications/services/notification.service';

export class StockCountLockActiveError extends Error {
  public code = 'STOCK_COUNT_LOCK_ACTIVE';
  public evaluationResult: OperationalLockEvaluationResult;

  constructor(result: OperationalLockEvaluationResult) {
    super(
      result.blockReason ||
        `Stock counting is currently active in ${result.warehouseName || 'this warehouse'}. Checkout and stock deduction are temporarily blocked.`
    );
    this.name = 'StockCountLockActiveError';
    this.evaluationResult = result;
  }
}

export class CountLockService {
  private notificationService = new NotificationService();

  /**
   * Activate operational lock when count session is released
   */
  async activateLock(
    params: {
      sessionId: string;
      companyId: bigint | string;
      warehouseId: bigint | string;
      locationId?: bigint | string | null;
      inventoryItemId?: bigint | string | null;
      lockMode: StockCountLockMode;
      actorEmployeeId?: string | null;
    },
    tx?: Prisma.TransactionClient
  ) {
    const client = tx ?? prisma;
    const companyIdBigInt = BigInt(params.companyId);
    const warehouseIdBigInt = BigInt(params.warehouseId);
    const locationIdBigInt = params.locationId ? BigInt(params.locationId) : null;
    const itemIdBigInt = params.inventoryItemId ? BigInt(params.inventoryItemId) : null;
    const actorEmpIdBigInt = params.actorEmployeeId ? BigInt(params.actorEmployeeId) : null;

    // Check if an active lock already exists for this session
    const existing = await client.inventoryCountOperationalLock.findFirst({
      where: {
        countSessionId: params.sessionId,
        status: 'ACTIVE',
      },
    });

    if (existing) {
      return existing;
    }

    const lock = await client.inventoryCountOperationalLock.create({
      data: {
        countSessionId: params.sessionId,
        companyId: companyIdBigInt,
        warehouseId: warehouseIdBigInt,
        locationId: locationIdBigInt,
        inventoryItemId: itemIdBigInt,
        lockMode: params.lockMode as any,
        status: 'ACTIVE',
        activatedByEmployeeId: actorEmpIdBigInt,
      },
      include: {
        warehouse: { select: { name: true, branchId: true } },
        countSession: { select: { sessionNumber: true, countType: true } },
      },
    });

    // Dispatch real-time operational notification (T023)
    try {
      await this.notificationService.createNotification({
        companyId: companyIdBigInt,
        branchId: lock.warehouse?.branchId ?? null,
        targetPermissionKey: 'pos.checkout',
        eventType: 'STOCK_COUNT_LOCK_ACTIVATED',
        entityType: 'INVENTORY_COUNT_SESSION',
        entityId: params.sessionId,
        titleEn: `Stock Count Active: ${lock.warehouse?.name}`,
        titleAr: `جرد المخزون نشط: ${lock.warehouse?.name}`,
        bodyEn: `Physical stock count (${lock.countSession.sessionNumber}) is in progress with ${params.lockMode} mode. Stock sales are restricted.`,
        bodyAr: `عملية جرد المخزون (${lock.countSession.sessionNumber}) قيد التنفيذ بنمط ${params.lockMode}. حركات الصرف مقيدة.`,
      });
    } catch {
      // Non-blocking notification dispatch
    }

    return lock;
  }

  /**
   * Evaluate lock against warehouse / location / item dimensions
   */
  async evaluateLock(
    request: EvaluateLockRequestInput,
    tx?: Prisma.TransactionClient
  ): Promise<OperationalLockEvaluationResult> {
    const validated = EvaluateLockRequestSchema.parse(request);
    const client = tx ?? prisma;

    const companyIdBigInt = BigInt(validated.companyId);
    const warehouseIdBigInt = BigInt(validated.warehouseId);
    const locationIdBigInt = validated.locationId ? BigInt(validated.locationId) : null;
    const itemIdBigInt = validated.inventoryItemId ? BigInt(validated.inventoryItemId) : null;

    // Query active locks for this warehouse
    const activeLocks = await client.inventoryCountOperationalLock.findMany({
      where: {
        companyId: companyIdBigInt,
        warehouseId: warehouseIdBigInt,
        status: 'ACTIVE',
      },
      include: {
        countSession: {
          select: {
            id: true,
            sessionNumber: true,
            name: true,
            lockMode: true,
          },
        },
        warehouse: {
          select: {
            name: true,
          },
        },
      },
    });

    if (activeLocks.length === 0) {
      return {
        isLocked: false,
        actionPermitted: true,
        affectedScopeType: 'WAREHOUSE',
        requiresSupervisorOverride: false,
      };
    }

    // Match in order of specificity: Item > Location > Warehouse
    let matchedLock = activeLocks.find(
      (l) => itemIdBigInt !== null && l.inventoryItemId !== null && l.inventoryItemId === itemIdBigInt
    );
    let scopeType: 'ITEM' | 'LOCATION' | 'WAREHOUSE' = 'ITEM';

    if (!matchedLock && locationIdBigInt !== null) {
      matchedLock = activeLocks.find(
        (l) => l.locationId !== null && l.locationId === locationIdBigInt
      );
      scopeType = 'LOCATION';
    }

    if (!matchedLock) {
      matchedLock = activeLocks.find((l) => l.locationId === null && l.inventoryItemId === null);
      scopeType = 'WAREHOUSE';
    }

    if (!matchedLock) {
      return {
        isLocked: false,
        actionPermitted: true,
        affectedScopeType: 'WAREHOUSE',
        requiresSupervisorOverride: false,
      };
    }

    const lockMode = matchedLock.lockMode as StockCountLockMode;
    const warehouseName = matchedLock.warehouse?.name || 'Warehouse';
    const sessionNumber = matchedLock.countSession.sessionNumber;

    if (lockMode === 'HARD_FREEZE') {
      return {
        isLocked: true,
        lockMode: 'HARD_FREEZE',
        sessionId: matchedLock.countSessionId,
        sessionNumber,
        warehouseId: validated.warehouseId,
        warehouseName,
        affectedScopeType: scopeType,
        actionPermitted: false,
        requiresSupervisorOverride: false,
        blockReason: `STOCK_COUNT_LOCK_ACTIVE: Warehouse ${warehouseName} is under HARD_FREEZE for count session ${sessionNumber}. Checkout and stock deductions are strictly prohibited.`,
      };
    }

    if (lockMode === 'SOFT_LOCK') {
      return {
        isLocked: true,
        lockMode: 'SOFT_LOCK',
        sessionId: matchedLock.countSessionId,
        sessionNumber,
        warehouseId: validated.warehouseId,
        warehouseName,
        affectedScopeType: scopeType,
        actionPermitted: false,
        requiresSupervisorOverride: true,
        blockReason: `STOCK_COUNT_LOCK_ACTIVE: Warehouse ${warehouseName} is under SOFT_LOCK for count session ${sessionNumber}. Supervisor override required to deduct stock.`,
      };
    }

    // SNAPSHOT_COUNT allows normal operations
    return {
      isLocked: false,
      lockMode: 'SNAPSHOT_COUNT',
      sessionId: matchedLock.countSessionId,
      sessionNumber,
      warehouseId: validated.warehouseId,
      warehouseName,
      affectedScopeType: scopeType,
      actionPermitted: true,
      requiresSupervisorOverride: false,
    };
  }

  /**
   * Release operational locks on a session
   */
  async releaseLock(
    sessionId: string,
    reason?: string,
    actorEmployeeId?: string,
    tx?: Prisma.TransactionClient
  ) {
    const client = tx ?? prisma;
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    const updated = await client.inventoryCountOperationalLock.updateMany({
      where: {
        countSessionId: sessionId,
        status: 'ACTIVE',
      },
      data: {
        status: 'RELEASED',
        releasedAt: new Date(),
        releasedByEmployeeId: actorEmpIdBigInt,
        releaseReason: reason ?? 'Session finalized or cancelled',
      },
    });

    return updated;
  }

  /**
   * Perform Emergency Lock Release with mandatory justification audit
   */
  async emergencyRelease(
    input: EmergencyLockReleaseInput,
    tx?: Prisma.TransactionClient
  ) {
    const validated = EmergencyLockReleaseSchema.parse(input);
    const client = tx ?? prisma;
    const actorEmpIdBigInt = validated.releasedByEmployeeId ? BigInt(validated.releasedByEmployeeId) : null;

    const lock = await client.inventoryCountOperationalLock.findUnique({
      where: { id: validated.lockId },
    });

    if (!lock) {
      throw new Error(`Operational lock not found: ${validated.lockId}`);
    }

    const updated = await client.inventoryCountOperationalLock.update({
      where: { id: validated.lockId },
      data: {
        status: 'RELEASED',
        releasedAt: new Date(),
        releasedByEmployeeId: actorEmpIdBigInt,
        releaseReason: validated.reason,
        isEmergencyRelease: true,
        emergencyNotes: validated.emergencyNotes ?? null,
      },
    });

    // Record high-severity security audit log
    await countAuditService.recordStatusChange(
      {
        sessionId: validated.sessionId,
        fromStatus: 'LOCKED',
        toStatus: 'EMERGENCY_RELEASED',
        action: 'EMERGENCY_LOCK_RELEASE',
        actorEmployeeId: validated.releasedByEmployeeId,
        reason: validated.reason,
        notes: validated.emergencyNotes ?? null,
        metadata: {
          lockId: validated.lockId,
          warehouseId: lock.warehouseId.toString(),
        },
      },
      client
    );

    return updated;
  }

  /**
   * Get active locks for a warehouse
   */
  async getActiveLocksForWarehouse(companyId: string, warehouseId: string) {
    return prisma.inventoryCountOperationalLock.findMany({
      where: {
        companyId: BigInt(companyId),
        warehouseId: BigInt(warehouseId),
        status: 'ACTIVE',
      },
      include: {
        countSession: {
          select: {
            sessionNumber: true,
            name: true,
            countType: true,
            startedAt: true,
          },
        },
        warehouse: {
          select: { name: true },
        },
      },
    });
  }

  /**
   * Fetch active POS lock notifications for banner rendering
   */
  async getActivePosNotificationsForWarehouse(
    companyId: string,
    warehouseId: string
  ): Promise<ActivePosLockNotificationDTO[]> {
    const locks = await this.getActiveLocksForWarehouse(companyId, warehouseId);

    return locks.map((l) => ({
      sessionId: l.countSessionId,
      sessionNumber: l.countSession.sessionNumber,
      warehouseId: l.warehouseId.toString(),
      warehouseName: l.warehouse.name,
      countType: l.countSession.countType,
      lockMode: l.lockMode as StockCountLockMode,
      startedAt: l.activatedAt.toISOString(),
      restrictedOperations:
        l.lockMode === 'HARD_FREEZE'
          ? ['POS Sales Checkout', 'Goods Issue', 'Transfer Dispatch']
          : l.lockMode === 'SOFT_LOCK'
          ? ['Unapproved POS Sales', 'Goods Issue']
          : ['No Restrictions (Dynamic Snapshot Reconciliation)'],
    }));
  }

  /**
   * Get all active locks across warehouses for a company
   */
  async getAllActiveLocks(companyId: string) {
    const locks = await prisma.inventoryCountOperationalLock.findMany({
      where: {
        companyId: BigInt(companyId),
        status: 'ACTIVE',
      },
      include: {
        countSession: {
          select: {
            sessionNumber: true,
            name: true,
            countType: true,
            startedAt: true,
          },
        },
        warehouse: {
          select: { name: true, warehouseCode: true },
        },
      },
      orderBy: { activatedAt: 'desc' },
    });

    return {
      success: true,
      data: locks.map((l) => ({
        id: l.id.toString(),
        warehouseId: l.warehouseId.toString(),
        warehouseName: l.warehouse.name,
        warehouseCode: l.warehouse.warehouseCode,
        sessionNumber: l.countSession.sessionNumber,
        countName: l.countSession.name,
        lockMode: l.lockMode,
        reason: l.releaseReason ?? 'Active Stock Count Lock',
        activatedAt: l.activatedAt.toISOString(),
      })),
    };
  }
}

export const countLockService = new CountLockService();
