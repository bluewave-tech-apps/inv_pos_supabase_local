/**
 * Warehouse Picking Operations Service
 * Guarantees zero physical stock deductions during picking
 * Routes damaged stock reclassifications to StockPostingEngine (STATUS_TRANSFER)
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/services/fulfillment-picking.service
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import Decimal from 'decimal.js';
import {
  CreatePickingTaskSchema,
  AssignPickingTaskSchema,
  ConfirmPickingTaskSchema,
  RecordShortageSchema,
  RecordDamagedStockSchema,
  type CreatePickingTaskRequest,
  type AssignPickingTaskRequest,
  type ConfirmPickingTaskRequest,
  type RecordShortageRequest,
  type RecordDamagedStockRequest,
} from '../schemas/warehouse-picking.schema';
import type { PickingTaskDTO, PickingTaskStatus } from '../types/fulfillment.types';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { stockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';
import { fulfillmentAuditService } from './fulfillment-audit.service';

export class FulfillmentPickingService {
  /**
   * Creates a picking task for an allocated fulfillment
   */
  async createPickingTask(
    input: CreatePickingTaskRequest,
    actorEmployeeId?: string | bigint
  ): Promise<PickingTaskDTO> {
    const validated = CreatePickingTaskSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const fulfillmentIdBigInt = BigInt(validated.fulfillmentId);

    const fulfillment = await prisma.fulfillment.findFirst({
      where: {
        id: fulfillmentIdBigInt,
        companyId: companyIdBigInt,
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
      throw new Error(`Fulfillment #${validated.fulfillmentId} not found.`);
    }

    if (
      fulfillment.status !== 'ALLOCATED' &&
      fulfillment.status !== 'RESERVED' &&
      fulfillment.status !== 'PARTIALLY_FULFILLED'
    ) {
      throw new Error(
        `Picking task cannot be created for fulfillment in '${fulfillment.status}' status.`
      );
    }

    // Generate concurrency-safe task number
    const taskNumber = await documentSequenceService.nextNumber({
      companyId: companyIdBigInt,
      branchId: fulfillment.branchId,
      documentType: 'PICKING_TASK',
    });

    return await prisma.$transaction(async (tx) => {
      const task = await tx.pickingTask.create({
        data: {
          companyId: companyIdBigInt,
          warehouseId: fulfillment.warehouseId,
          fulfillmentId: fulfillmentIdBigInt,
          taskNumber,
          status: validated.assignedToEmployeeId ? 'ASSIGNED' : 'PENDING',
          assignedToEmployeeId: validated.assignedToEmployeeId
            ? BigInt(validated.assignedToEmployeeId)
            : null,
          notes: validated.notes ?? null,
          items: {
            create: fulfillment.lines.map((l) => ({
              fulfillmentLineId: l.id,
              inventoryItemId: l.inventoryItemId,
              requestedQuantity: l.requestedQuantity,
              pickedQuantity: '0.0000',
              shortageQuantity: '0.0000',
              damagedQuantity: '0.0000',
            })),
          },
        },
        include: {
          items: {
            include: {
              inventoryItem: { select: { id: true, inventoryCode: true } },
              serials: true,
            },
          },
          warehouse: { select: { name: true } },
          fulfillment: { select: { fulfillmentNumber: true } },
          assignedToEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      // Update fulfillment status to PICKING
      await tx.fulfillment.update({
        where: { id: fulfillment.id },
        data: { status: 'PICKING' },
      });

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBigInt,
          fulfillmentId: fulfillment.id,
          previousStatus: fulfillment.status,
          newStatus: 'PICKING',
          changedByEmployeeId: actorEmployeeId,
          operationType: 'CREATE_PICKING_TASK',
          reason: `Picking task #${taskNumber} generated`,
        },
        tx
      );

      return this.mapToDto(task);
    });
  }

  /**
   * Assign a picking task to an employee
   */
  async assignTask(
    input: AssignPickingTaskRequest,
    actorEmployeeId?: string | bigint
  ): Promise<PickingTaskDTO> {
    const validated = AssignPickingTaskSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const taskIdBigInt = BigInt(validated.pickingTaskId);
    const employeeIdBigInt = BigInt(validated.assignedToEmployeeId);

    const task = await prisma.pickingTask.update({
      where: {
        id: taskIdBigInt,
        companyId: companyIdBigInt,
      },
      data: {
        assignedToEmployeeId: employeeIdBigInt,
        status: 'ASSIGNED',
      },
      include: {
        items: {
          include: {
            inventoryItem: { select: { id: true, inventoryCode: true } },
            serials: true,
          },
        },
        warehouse: { select: { name: true } },
        fulfillment: { select: { fulfillmentNumber: true } },
        assignedToEmployee: { select: { firstName: true, lastName: true } },
      },
    });

    return this.mapToDto(task);
  }

  /**
   * Starts picking execution
   */
  async startPicking(
    taskId: string,
    companyId: string,
    actorEmployeeId?: string | bigint
  ): Promise<PickingTaskDTO> {
    const task = await prisma.pickingTask.update({
      where: {
        id: BigInt(taskId),
        companyId: BigInt(companyId),
      },
      data: {
        status: 'IN_PROGRESS',
        startedAt: new Date(),
      },
      include: {
        items: {
          include: {
            inventoryItem: { select: { id: true, inventoryCode: true } },
            serials: true,
          },
        },
        warehouse: { select: { name: true } },
        fulfillment: { select: { fulfillmentNumber: true } },
        assignedToEmployee: { select: { firstName: true, lastName: true } },
      },
    });

    return this.mapToDto(task);
  }

  /**
   * Confirms picked items, serial numbers, and updates quantities without physical stock deductions
   */
  async confirmPickedItems(
    input: ConfirmPickingTaskRequest,
    actorEmployeeId?: string | bigint
  ): Promise<PickingTaskDTO> {
    const validated = ConfirmPickingTaskSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const taskIdBigInt = BigInt(validated.pickingTaskId);

    const task = await prisma.pickingTask.findFirst({
      where: {
        id: taskIdBigInt,
        companyId: companyIdBigInt,
      },
      include: {
        items: true,
        fulfillment: true,
      },
    });

    if (!task) {
      throw new Error(`Picking Task #${validated.pickingTaskId} not found.`);
    }

    return await prisma.$transaction(async (tx) => {
      for (const itemInput of validated.items) {
        const taskItem = task.items.find(
          (ti) => ti.id.toString() === itemInput.pickingTaskItemId
        );
        if (!taskItem) {
          throw new Error(`Task item #${itemInput.pickingTaskItemId} not found.`);
        }

        const pickedQty = new Decimal(itemInput.pickedQuantity);
        const reqQty = new Decimal(taskItem.requestedQuantity);

        if (pickedQty.gt(reqQty)) {
          throw new Error(
            `Picked quantity (${pickedQty}) cannot exceed requested quantity (${reqQty}).`
          );
        }

        // Update PickingTaskItem
        await tx.pickingTaskItem.update({
          where: { id: taskItem.id },
          data: {
            pickedQuantity: pickedQty.toFixed(4),
            shortageQuantity: new Decimal(itemInput.shortageQuantity).toFixed(4),
            damagedQuantity: new Decimal(itemInput.damagedQuantity).toFixed(4),
            locationId: itemInput.locationId ? BigInt(itemInput.locationId) : null,
            batchId: itemInput.batchId ? BigInt(itemInput.batchId) : null,
            notes: itemInput.notes ?? null,
          },
        });

        // Insert serial numbers if provided
        if (itemInput.serialNumbers && itemInput.serialNumbers.length > 0) {
          for (const sn of itemInput.serialNumbers) {
            // Find or link inventory serial number
            const serialRecord = await tx.inventorySerialNumber.findFirst({
              where: {
                companyId: companyIdBigInt,
                inventoryItemId: taskItem.inventoryItemId,
                serialNumber: sn,
              },
            });

            if (serialRecord) {
              await tx.pickingItemSerial.upsert({
                where: {
                  pickingTaskItemId_inventorySerialNumberId: {
                    pickingTaskItemId: taskItem.id,
                    inventorySerialNumberId: serialRecord.id,
                  },
                },
                create: {
                  pickingTaskItemId: taskItem.id,
                  inventorySerialNumberId: serialRecord.id,
                  serialNumber: sn,
                },
                update: {},
              });
            }
          }
        }

        // Update FulfillmentLineItem pickedQuantity
        await tx.fulfillmentLineItem.update({
          where: { id: taskItem.fulfillmentLineId },
          data: {
            pickedQuantity: pickedQty.toFixed(4),
          },
        });
      }

      // Mark PickingTask completed
      const updatedTask = await tx.pickingTask.update({
        where: { id: task.id },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
        },
        include: {
          items: {
            include: {
              inventoryItem: { select: { id: true, inventoryCode: true } },
              serials: true,
            },
          },
          warehouse: { select: { name: true } },
          fulfillment: { select: { fulfillmentNumber: true } },
          assignedToEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      // Update fulfillment status to PICKED
      await tx.fulfillment.update({
        where: { id: task.fulfillmentId },
        data: {
          status: 'PICKED',
          pickedAt: new Date(),
        },
      });

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBigInt,
          fulfillmentId: task.fulfillmentId,
          previousStatus: task.fulfillment.status,
          newStatus: 'PICKED',
          changedByEmployeeId: actorEmployeeId,
          operationType: 'CONFIRM_PICKING',
          reason: `Picking task #${task.taskNumber} completed`,
        },
        tx
      );

      return this.mapToDto(updatedTask);
    });
  }

  /**
   * Records a shortage discovered during picking and logs an operational exception
   */
  async recordShortage(
    input: RecordShortageRequest,
    actorEmployeeId?: string | bigint
  ): Promise<void> {
    const validated = RecordShortageSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const taskItemIdBigInt = BigInt(validated.pickingTaskItemId);

    const taskItem = await prisma.pickingTaskItem.findUnique({
      where: { id: taskItemIdBigInt },
      include: {
        pickingTask: true,
      },
    });

    if (!taskItem) {
      throw new Error(`Picking task item #${validated.pickingTaskItemId} not found.`);
    }

    await prisma.$transaction(async (tx) => {
      // Update shortage on item
      await tx.pickingTaskItem.update({
        where: { id: taskItemIdBigInt },
        data: {
          shortageQuantity: new Decimal(validated.shortageQuantity).toFixed(4),
        },
      });

      // Create operational exception
      await tx.fulfillmentException.create({
        data: {
          companyId: companyIdBigInt,
          fulfillmentId: taskItem.pickingTask.fulfillmentId,
          exceptionType: 'PICKING_SHORTAGE',
          severity: 'HIGH',
          status: 'OPEN',
          reportedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          description: `Picking shortage of ${validated.shortageQuantity} units: ${validated.reason}`,
        },
      });
    });
  }

  /**
   * Records damaged stock during picking and routes condition reclassification through StockPostingEngine
   */
  async recordDamagedItems(
    input: RecordDamagedStockRequest,
    actorEmployeeId?: string | bigint
  ): Promise<void> {
    const validated = RecordDamagedStockSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const taskItemIdBigInt = BigInt(validated.pickingTaskItemId);

    const taskItem = await prisma.pickingTaskItem.findUnique({
      where: { id: taskItemIdBigInt },
      include: {
        pickingTask: true,
      },
    });

    if (!taskItem) {
      throw new Error(`Picking task item #${validated.pickingTaskItemId} not found.`);
    }

    // 1. Route status transfer through StockPostingEngine: AVAILABLE -> DAMAGED
    const idempotencyKey = `dam-pick-${taskItem.id}-${Date.now()}`;
    await stockPostingEngine.postTransaction(
      {
        companyId: validated.companyId,
        warehouseId: taskItem.pickingTask.warehouseId.toString(),
        transactionType: 'STATUS_TRANSFER',
        idempotencyKey,
        notes: `Damaged stock found during picking #${taskItem.pickingTask.taskNumber}: ${validated.defectDescription}`,
        lines: [
          {
            inventoryItemId: taskItem.inventoryItemId.toString(),
            quantity: validated.damagedQuantity,
            stockStatus: 'DAMAGED',
            locationId: validated.locationId ?? undefined,
            batchId: validated.batchId ?? undefined,
          },
        ],
      },
      actorEmployeeId?.toString()
    );

    // 2. Update task item and log exception
    await prisma.$transaction(async (tx) => {
      await tx.pickingTaskItem.update({
        where: { id: taskItemIdBigInt },
        data: {
          damagedQuantity: new Decimal(validated.damagedQuantity).toFixed(4),
        },
      });

      await tx.fulfillmentException.create({
        data: {
          companyId: companyIdBigInt,
          fulfillmentId: taskItem.pickingTask.fulfillmentId,
          exceptionType: 'DAMAGED_STOCK',
          severity: 'HIGH',
          status: 'OPEN',
          reportedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          description: `Damaged stock of ${validated.damagedQuantity} units: ${validated.defectDescription}`,
        },
      });
    });
  }

  private mapToDto(task: any): PickingTaskDTO {
    return {
      id: task.id.toString(),
      taskNumber: task.taskNumber,
      fulfillmentId: task.fulfillmentId.toString(),
      fulfillmentNumber: task.fulfillment?.fulfillmentNumber ?? '',
      warehouseId: task.warehouseId.toString(),
      warehouseName: task.warehouse?.name ?? '',
      status: task.status,
      assignedToEmployeeId: task.assignedToEmployeeId?.toString() ?? null,
      assignedToEmployeeName: task.assignedToEmployee
        ? `${task.assignedToEmployee.firstName} ${task.assignedToEmployee.lastName}`
        : null,
      startedAt: task.startedAt?.toISOString() ?? null,
      completedAt: task.completedAt?.toISOString() ?? null,
      notes: task.notes,
      items: (task.items ?? []).map((ti: any) => ({
        id: ti.id.toString(),
        pickingTaskId: ti.pickingTaskId.toString(),
        fulfillmentLineId: ti.fulfillmentLineId.toString(),
        inventoryItemId: ti.inventoryItemId.toString(),
        productName: ti.inventoryItem?.inventoryCode ?? '',
        sku: ti.inventoryItem?.inventoryCode ?? '',
        locationId: ti.locationId?.toString() ?? null,
        batchId: ti.batchId?.toString() ?? null,
        requestedQuantity: Number(ti.requestedQuantity),
        pickedQuantity: Number(ti.pickedQuantity),
        shortageQuantity: Number(ti.shortageQuantity),
        damagedQuantity: Number(ti.damagedQuantity),
        serialsCount: (ti.serials ?? []).length,
        serials: (ti.serials ?? []).map((s: any) => s.serialNumber),
        notes: ti.notes,
      })),
    };
  }
}

export const fulfillmentPickingService = new FulfillmentPickingService();
