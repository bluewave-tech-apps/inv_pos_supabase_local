/**
 * Stock Count Session Service
 * Enforces lifecycle state machine, duplicate active session prevention, and audit tracking.
 * Feature: 019-stock-count-management (T014)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import { DocumentSequenceService } from '@/modules/documents/services/document-sequence.service';
import {
  CreateCountSessionSchema,
  TransitionSessionStatusSchema,
  isValidSessionTransition,
  type CreateCountSessionInput,
  type TransitionSessionStatusInput,
} from '../schemas/count-session.schema';
import type {
  CountSessionSummaryDTO,
  CountSessionDetailDTO,
  StockCountSessionStatus,
} from '../types/stock-count.types';
import { countAuditService } from './count-audit.service';
import { countLockService } from './count-lock.service';
import { countSnapshotService } from './count-snapshot.service';

const ACTIVE_SESSION_STATUSES: StockCountSessionStatus[] = [
  'RELEASED',
  'IN_PROGRESS',
  'PAUSED',
  'COUNT_COMPLETED',
  'UNDER_REVIEW',
  'RECOUNT_REQUIRED',
  'PENDING_APPROVAL',
  'APPROVED',
];

export class CountSessionService {
  private documentSequenceService = new DocumentSequenceService();

  /**
   * Create a new stock count session
   */
  async createSession(
    input: CreateCountSessionInput,
    actorEmployeeId?: string,
    tx?: Prisma.TransactionClient
  ): Promise<CountSessionDetailDTO> {
    const validated = CreateCountSessionSchema.parse(input);
    const client = tx ?? prisma;

    const companyIdBigInt = BigInt(validated.companyId);
    const warehouseIdBigInt = BigInt(validated.warehouseId);
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;
    const supervisorIdBigInt = validated.supervisorEmployeeId
      ? BigInt(validated.supervisorEmployeeId)
      : actorEmpIdBigInt;

    // Check duplicate active session for the same warehouse
    const activeExisting = await client.inventoryCountSession.findFirst({
      where: {
        companyId: companyIdBigInt,
        warehouseId: warehouseIdBigInt,
        status: { in: ACTIVE_SESSION_STATUSES as any },
      },
    });

    if (activeExisting) {
      throw new Error(
        `Cannot create count session: Warehouse already has an active count session (${activeExisting.sessionNumber}) in status ${activeExisting.status}.`
      );
    }

    // Generate concurrency-safe session number
    const sessionNumber = await this.documentSequenceService.nextNumber(
      {
        companyId: validated.companyId,
        documentType: 'STOCK_COUNT_SESSION',
        prefix: 'CNT-SESS',
      },
      client
    );

    const session = await client.inventoryCountSession.create({
      data: {
        companyId: companyIdBigInt,
        warehouseId: warehouseIdBigInt,
        planId: validated.planId ?? null,
        sessionNumber,
        name: validated.name,
        countType: validated.countType as any,
        lockMode: validated.lockMode as any,
        status: 'DRAFT',
        isBlindCount: validated.isBlindCount,
        scheduledStartDate: validated.scheduledStartDate ? new Date(validated.scheduledStartDate) : null,
        scheduledEndDate: validated.scheduledEndDate ? new Date(validated.scheduledEndDate) : null,
        supervisorEmployeeId: supervisorIdBigInt,
        notes: validated.notes ?? null,
        scopes: validated.scopes && validated.scopes.length > 0
          ? {
              create: validated.scopes.map((s) => ({
                locationId: s.locationId ? BigInt(s.locationId) : null,
                categoryId: s.categoryId ? BigInt(s.categoryId) : null,
                productId: s.productId ? BigInt(s.productId) : null,
                variantId: s.variantId ? BigInt(s.variantId) : null,
                batchId: s.batchId ? BigInt(s.batchId) : null,
              })),
            }
          : undefined,
      },
      include: {
        warehouse: { select: { id: true, name: true, warehouseCode: true } },
        plan: { select: { id: true, planNumber: true, name: true } },
        supervisorEmployee: { select: { firstName: true, lastName: true } },
        approvedByEmployee: { select: { firstName: true, lastName: true } },
        postedByEmployee: { select: { firstName: true, lastName: true } },
        scopes: {
          include: {
            location: { select: { locationCode: true } },
            category: { select: { name: true } },
            product: { select: { name: true } },
            batch: { select: { batchNumber: true } },
          },
        },
      },
    });

    // Record audit creation
    await countAuditService.recordStatusChange(
      {
        sessionId: session.id,
        fromStatus: null,
        toStatus: 'DRAFT',
        action: 'CREATE_SESSION',
        actorEmployeeId,
        notes: `Count session created: ${session.sessionNumber}`,
      },
      client
    );

    return this.mapToDetailDTO(session);
  }

  /**
   * Transition session lifecycle status with strict state machine verification
   */
  async transitionStatus(
    input: TransitionSessionStatusInput,
    actorEmployeeId?: string,
    tx?: Prisma.TransactionClient
  ): Promise<CountSessionDetailDTO> {
    const validated = TransitionSessionStatusSchema.parse(input);
    const client = tx ?? prisma;
    const effectiveActorId = validated.actorEmployeeId || actorEmployeeId;
    const actorEmpIdBigInt = effectiveActorId ? BigInt(effectiveActorId) : null;

    const session = await client.inventoryCountSession.findUnique({
      where: { id: validated.sessionId },
      include: {
        warehouse: true,
      },
    });

    if (!session) {
      throw new Error(`Count session not found: ${validated.sessionId}`);
    }

    const currentStatus = session.status as string;
    const targetStatus = validated.targetStatus as string;

    // Validate state machine rule
    if (!isValidSessionTransition(currentStatus, targetStatus)) {
      throw new Error(
        `Invalid status transition from ${currentStatus} to ${targetStatus} for session ${session.sessionNumber}.`
      );
    }

    // Check duplicate active session if transitioning to RELEASED
    if (targetStatus === 'RELEASED') {
      const activeAnother = await client.inventoryCountSession.findFirst({
        where: {
          companyId: session.companyId,
          warehouseId: session.warehouseId,
          id: { not: session.id },
          status: { in: ACTIVE_SESSION_STATUSES as any },
        },
      });

      if (activeAnother) {
        throw new Error(
          `Cannot release count session: Warehouse already has another active count session (${activeAnother.sessionNumber}) in status ${activeAnother.status}.`
        );
      }
    }

    const now = new Date();
    const updateData: Prisma.InventoryCountSessionUpdateInput = {
      status: targetStatus as any,
      version: { increment: 1 },
    };

    if (targetStatus === 'RELEASED') {
      if (!session.startedAt) updateData.startedAt = now;
      if (!session.snapshotCapturedAt) updateData.snapshotCapturedAt = now;

      // Activate operational lock on warehouse scope (T022)
      await countLockService.activateLock(
        {
          sessionId: session.id,
          companyId: session.companyId,
          warehouseId: session.warehouseId,
          lockMode: session.lockMode as any,
          actorEmployeeId: effectiveActorId,
        },
        client
      );

      // Capture immutable baseline stock snapshot at release (T039)
      await countSnapshotService.captureBaselineSnapshot(session.id, client);
    } else if (targetStatus === 'IN_PROGRESS' && !session.startedAt) {
      updateData.startedAt = now;
    } else if (targetStatus === 'COUNT_COMPLETED') {
      updateData.completedAt = now;
    } else if (targetStatus === 'APPROVED') {
      updateData.approvedAt = now;
      updateData.approvedByEmployee = actorEmpIdBigInt ? { connect: { id: actorEmpIdBigInt } } : undefined;
    } else if (targetStatus === 'POSTED') {
      updateData.postedAt = now;
      updateData.postedByEmployee = actorEmpIdBigInt ? { connect: { id: actorEmpIdBigInt } } : undefined;
      // Release operational lock on successful posting (T022)
      await countLockService.releaseLock(session.id, 'Session posted to ledger', effectiveActorId, client);
    } else if (targetStatus === 'CLOSED') {
      await countLockService.releaseLock(session.id, 'Session closed', effectiveActorId, client);
    } else if (targetStatus === 'CANCELLED') {
      updateData.cancellationReason = validated.reason;
      updateData.cancelledByEmployee = actorEmpIdBigInt ? { connect: { id: actorEmpIdBigInt } } : undefined;
      // Release operational lock on cancellation (T022)
      await countLockService.releaseLock(session.id, validated.reason, effectiveActorId, client);
    }

    const updated = await client.inventoryCountSession.update({
      where: { id: session.id },
      data: updateData,
      include: {
        warehouse: { select: { id: true, name: true, warehouseCode: true } },
        plan: { select: { id: true, planNumber: true, name: true } },
        supervisorEmployee: { select: { firstName: true, lastName: true } },
        approvedByEmployee: { select: { firstName: true, lastName: true } },
        postedByEmployee: { select: { firstName: true, lastName: true } },
        scopes: {
          include: {
            location: { select: { locationCode: true } },
            category: { select: { name: true } },
            product: { select: { name: true } },
            batch: { select: { batchNumber: true } },
          },
        },
      },
    });

    // Record status transition in audit log
    await countAuditService.recordStatusChange(
      {
        sessionId: session.id,
        fromStatus: currentStatus,
        toStatus: targetStatus,
        action: `TRANSITION_TO_${targetStatus}`,
        actorEmployeeId: effectiveActorId,
        reason: validated.reason,
        notes: validated.notes ?? null,
      },
      client
    );

    return this.mapToDetailDTO(updated);
  }

  /**
   * Get single session detail by ID
   */
  async getSessionById(id: string): Promise<CountSessionDetailDTO | null> {
    const session = await prisma.inventoryCountSession.findUnique({
      where: { id },
      include: {
        warehouse: { select: { id: true, name: true, warehouseCode: true } },
        plan: { select: { id: true, planNumber: true, name: true } },
        supervisorEmployee: { select: { firstName: true, lastName: true } },
        approvedByEmployee: { select: { firstName: true, lastName: true } },
        postedByEmployee: { select: { firstName: true, lastName: true } },
        adjustmentTransaction: { select: { transactionNumber: true } },
        scopes: {
          include: {
            location: { select: { locationCode: true } },
            category: { select: { name: true } },
            product: { select: { name: true } },
            batch: { select: { batchNumber: true } },
          },
        },
        operationalLocks: {
          where: { status: 'ACTIVE' },
          select: { id: true, status: true },
        },
      },
    });

    if (!session) return null;
    return this.mapToDetailDTO(session);
  }

  /**
   * List count sessions with filters
   */
  async listSessions(params: {
    companyId: string;
    warehouseId?: string;
    status?: string;
    countType?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ items: CountSessionSummaryDTO[]; total: number }> {
    const where: Prisma.InventoryCountSessionWhereInput = {
      companyId: BigInt(params.companyId),
      warehouseId: params.warehouseId ? BigInt(params.warehouseId) : undefined,
      status: params.status ? (params.status as any) : undefined,
      countType: params.countType ? (params.countType as any) : undefined,
      name: params.search
        ? { contains: params.search, mode: 'insensitive' }
        : undefined,
    };

    const [items, total] = await Promise.all([
      prisma.inventoryCountSession.findMany({
        where,
        include: {
          warehouse: { select: { id: true, name: true, warehouseCode: true } },
          supervisorEmployee: { select: { firstName: true, lastName: true } },
          operationalLocks: {
            where: { status: 'ACTIVE' },
            select: { id: true, status: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: params.limit ?? 50,
        skip: params.offset ?? 0,
      }),
      prisma.inventoryCountSession.count({ where }),
    ]);

    return {
      items: items.map((s) => this.mapToSummaryDTO(s)),
      total,
    };
  }

  private mapToSummaryDTO(session: any): CountSessionSummaryDTO {
    const activeLock = session.operationalLocks && session.operationalLocks.length > 0;
    const supervisorName = session.supervisorEmployee
      ? `${session.supervisorEmployee.firstName} ${session.supervisorEmployee.lastName}`.trim()
      : null;

    return {
      id: session.id,
      sessionNumber: session.sessionNumber,
      name: session.name,
      warehouseId: session.warehouseId.toString(),
      warehouseName: session.warehouse?.name ?? '',
      warehouseCode: session.warehouse?.warehouseCode ?? '',
      countType: session.countType,
      lockMode: session.lockMode,
      status: session.status,
      isBlindCount: session.isBlindCount,
      scheduledStartDate: session.scheduledStartDate ? session.scheduledStartDate.toISOString() : null,
      scheduledEndDate: session.scheduledEndDate ? session.scheduledEndDate.toISOString() : null,
      startedAt: session.startedAt ? session.startedAt.toISOString() : null,
      completedAt: session.completedAt ? session.completedAt.toISOString() : null,
      approvedAt: session.approvedAt ? session.approvedAt.toISOString() : null,
      postedAt: session.postedAt ? session.postedAt.toISOString() : null,
      totalItemsCounted: session.totalItemsCounted,
      discrepantItemsCount: session.discrepantItemsCount,
      totalVarianceQuantity: session.totalVarianceQuantity ? session.totalVarianceQuantity.toString() : '0.0000',
      totalVarianceValue: session.totalVarianceValue ? session.totalVarianceValue.toString() : '0.0000',
      lockStatus: activeLock ? 'ACTIVE' : session.status === 'POSTED' || session.status === 'CLOSED' ? 'RELEASED' : 'NONE',
      supervisorEmployeeId: session.supervisorEmployeeId ? session.supervisorEmployeeId.toString() : null,
      supervisorName,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
    };
  }

  private mapToDetailDTO(session: any): CountSessionDetailDTO {
    const summary = this.mapToSummaryDTO(session);
    const approvedByName = session.approvedByEmployee
      ? `${session.approvedByEmployee.firstName} ${session.approvedByEmployee.lastName}`.trim()
      : null;
    const postedByName = session.postedByEmployee
      ? `${session.postedByEmployee.firstName} ${session.postedByEmployee.lastName}`.trim()
      : null;

    return {
      ...summary,
      planId: session.planId ?? null,
      planNumber: session.plan?.planNumber ?? null,
      planName: session.plan?.name ?? null,
      notes: session.notes ?? null,
      cancellationReason: session.cancellationReason ?? null,
      reopenReason: session.reopenReason ?? null,
      adjustmentTransactionId: session.adjustmentTransactionId ? session.adjustmentTransactionId.toString() : null,
      adjustmentTransactionNumber: session.adjustmentTransaction?.transactionNumber ?? null,
      approvedByEmployeeId: session.approvedByEmployeeId ? session.approvedByEmployeeId.toString() : null,
      approvedByName,
      postedByEmployeeId: session.postedByEmployeeId ? session.postedByEmployeeId.toString() : null,
      postedByName,
      scopes: (session.scopes || []).map((s: any) => ({
        id: s.id,
        sessionId: s.countSessionId,
        locationId: s.locationId ? s.locationId.toString() : null,
        locationCode: s.location?.locationCode ?? null,
        categoryId: s.categoryId ? s.categoryId.toString() : null,
        categoryName: s.category?.name ?? null,
        productId: s.productId ? s.productId.toString() : null,
        productName: s.product?.name ?? null,
        variantId: s.variantId ? s.variantId.toString() : null,
        batchId: s.batchId ? s.batchId.toString() : null,
        batchNumber: s.batch?.batchNumber ?? null,
      })),
    };
  }
}

export const countSessionService = new CountSessionService();
