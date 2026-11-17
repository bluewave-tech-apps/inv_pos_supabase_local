/**
 * Stock Count Task Assignment Service
 * Feature: 019-stock-count-management (T031)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import {
  AssignCountTaskSchema,
  type AssignCountTaskInput,
} from '../schemas/count-entry.schema';

export class CountAssignmentService {
  /**
   * Assign a counting section (zone/location/category) to an employee
   */
  async assignTask(
    input: AssignCountTaskInput,
    assignedByEmployeeId?: string,
    tx?: Prisma.TransactionClient
  ) {
    const validated = AssignCountTaskSchema.parse(input);
    const client = tx ?? prisma;

    const assigneeIdBigInt = BigInt(validated.assigneeEmployeeId);
    const assignedByIdBigInt = assignedByEmployeeId ? BigInt(assignedByEmployeeId) : null;
    const zoneIdBigInt = validated.zoneId ? BigInt(validated.zoneId) : null;
    const locationIdBigInt = validated.locationId ? BigInt(validated.locationId) : null;
    const categoryIdBigInt = validated.categoryId ? BigInt(validated.categoryId) : null;

    const assignment = await client.inventoryCountAssignment.create({
      data: {
        countSessionId: validated.sessionId,
        assigneeEmployeeId: assigneeIdBigInt,
        assignedByEmployeeId: assignedByIdBigInt,
        zoneId: zoneIdBigInt,
        locationId: locationIdBigInt,
        categoryId: categoryIdBigInt,
        roundNumber: validated.roundNumber,
        status: 'PENDING',
        notes: validated.notes ?? null,
      },
      include: {
        assigneeEmployee: { select: { firstName: true, lastName: true } },
        location: { select: { locationCode: true } },
        category: { select: { name: true } },
      },
    });

    return {
      id: assignment.id,
      sessionId: assignment.countSessionId,
      assigneeEmployeeId: assignment.assigneeEmployeeId.toString(),
      assigneeName: `${assignment.assigneeEmployee.firstName} ${assignment.assigneeEmployee.lastName}`.trim(),
      locationId: assignment.locationId ? assignment.locationId.toString() : null,
      locationCode: assignment.location?.locationCode ?? null,
      categoryId: assignment.categoryId ? assignment.categoryId.toString() : null,
      categoryName: assignment.category?.name ?? null,
      roundNumber: assignment.roundNumber,
      status: assignment.status,
      notes: assignment.notes,
      createdAt: assignment.createdAt.toISOString(),
    };
  }

  /**
   * Reassign a task to a different counter
   */
  async reassignTask(
    assignmentId: string,
    newAssigneeEmployeeId: string,
    assignedByEmployeeId?: string,
    tx?: Prisma.TransactionClient
  ) {
    const client = tx ?? prisma;
    const newAssigneeBigInt = BigInt(newAssigneeEmployeeId);
    const assignedByIdBigInt = assignedByEmployeeId ? BigInt(assignedByEmployeeId) : null;

    const updated = await client.inventoryCountAssignment.update({
      where: { id: assignmentId },
      data: {
        assigneeEmployeeId: newAssigneeBigInt,
        assignedByEmployeeId: assignedByIdBigInt,
        status: 'PENDING',
      },
      include: {
        assigneeEmployee: { select: { firstName: true, lastName: true } },
      },
    });

    return {
      id: updated.id,
      assigneeEmployeeId: updated.assigneeEmployeeId.toString(),
      assigneeName: `${updated.assigneeEmployee.firstName} ${updated.assigneeEmployee.lastName}`.trim(),
      status: updated.status,
    };
  }

  /**
   * List assignments for an employee
   */
  async getAssignedTasksForEmployee(employeeId: string, sessionId?: string) {
    const where: Prisma.InventoryCountAssignmentWhereInput = {
      assigneeEmployeeId: BigInt(employeeId),
      countSessionId: sessionId ? sessionId : undefined,
    };

    const assignments = await prisma.inventoryCountAssignment.findMany({
      where,
      include: {
        countSession: {
          select: {
            sessionNumber: true,
            name: true,
            warehouse: { select: { name: true } },
            status: true,
          },
        },
        location: { select: { locationCode: true } },
        category: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return assignments.map((a) => ({
      id: a.id,
      sessionId: a.countSessionId,
      sessionNumber: a.countSession.sessionNumber,
      sessionName: a.countSession.name,
      warehouseName: a.countSession.warehouse.name,
      sessionStatus: a.countSession.status,
      locationId: a.locationId ? a.locationId.toString() : null,
      locationCode: a.location?.locationCode ?? null,
      categoryId: a.categoryId ? a.categoryId.toString() : null,
      categoryName: a.category?.name ?? null,
      roundNumber: a.roundNumber,
      status: a.status,
      notes: a.notes,
      createdAt: a.createdAt.toISOString(),
    }));
  }
}

export const countAssignmentService = new CountAssignmentService();
