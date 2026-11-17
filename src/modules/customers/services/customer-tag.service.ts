/**
 * Customer Tags Management Service
 * Feature: 018-customer-management (T033)
 */

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import {
  AssignCustomerTagsSchema,
  CustomerTagInputSchema,
  type CustomerTagInput,
} from '../schemas/customer.schema';
import type { CustomerTagDto } from '../types/customer.types';
import { customerAuditService } from './customer-audit.service';
import { CustomerDomainError } from './customer.service';

export class CustomerTagService {
  private mapTagDto(row: any): CustomerTagDto {
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      tagCode: row.tagCode,
      name: row.name,
      color: row.color ?? null,
      isActive: row.isActive,
      customerCount: row._count?.assignments ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listTags(
    companyId: string | bigint,
    options?: { onlyActive?: boolean; search?: string }
  ): Promise<CustomerTagDto[]> {
    const cid = BigInt(String(companyId));
    const where: Prisma.CustomerTagWhereInput = {
      companyId: cid,
      ...(options?.onlyActive ? { isActive: true } : {}),
    };
    if (options?.search && options.search.trim().length > 0) {
      const q = options.search.trim();
      where.OR = [
        { tagCode: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.customerTag.findMany({
      where,
      include: {
        _count: { select: { assignments: true } },
      },
      orderBy: { name: 'asc' },
    });

    return rows.map((r) => this.mapTagDto(r));
  }

  async createTag(
    companyId: string | bigint,
    rawInput: CustomerTagInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerTagDto> {
    const input = CustomerTagInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const created = await tx.customerTag.create({
        data: {
          companyId: cid,
          tagCode: input.tagCode.trim().toUpperCase(),
          name: input.name.trim(),
          color: input.color ?? null,
          isActive: input.isActive,
        },
        include: {
          _count: { select: { assignments: true } },
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        entityType: 'CustomerTag',
        entityId: created.id,
        action: 'TAG_CREATED',
        actorEmployeeId: empId,
        newValues: { tagCode: created.tagCode, name: created.name },
      });

      return this.mapTagDto(created);
    });
  }

  async updateTag(
    companyId: string | bigint,
    tagId: string | bigint,
    rawInput: Partial<CustomerTagInput>,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerTagDto> {
    const cid = BigInt(String(companyId));
    const tid = BigInt(String(tagId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const existing = await tx.customerTag.findFirst({
        where: { id: tid, companyId: cid },
      });
      if (!existing) {
        throw new CustomerDomainError(`Customer tag #${tagId} not found.`, 'NOT_FOUND', 404);
      }

      const merged = CustomerTagInputSchema.parse({
        tagCode: rawInput.tagCode ?? existing.tagCode,
        name: rawInput.name ?? existing.name,
        color: rawInput.color !== undefined ? rawInput.color : existing.color,
        isActive: rawInput.isActive ?? existing.isActive,
      });

      const updated = await tx.customerTag.update({
        where: { id: tid },
        data: {
          tagCode: merged.tagCode.trim().toUpperCase(),
          name: merged.name.trim(),
          color: merged.color ?? null,
          isActive: merged.isActive,
        },
        include: {
          _count: { select: { assignments: true } },
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        entityType: 'CustomerTag',
        entityId: tid,
        action: 'TAG_UPDATED',
        actorEmployeeId: empId,
        oldValues: { name: existing.name, isActive: existing.isActive },
        newValues: { name: updated.name, isActive: updated.isActive },
      });

      return this.mapTagDto(updated);
    });
  }

  async assignTagsToCustomer(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: { tagIds: string[] },
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerTagDto[]> {
    const input = AssignCustomerTagsSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const cust = await tx.customer.findFirst({
        where: { id: custId, companyId: cid },
        select: { id: true },
      });
      if (!cust) {
        throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
      }

      const tagBigIds = Array.from(new Set(input.tagIds)).map((id) => BigInt(id));
      const tags = await tx.customerTag.findMany({
        where: { id: { in: tagBigIds }, companyId: cid, isActive: true },
      });
      if (tags.length !== tagBigIds.length) {
        throw new CustomerDomainError(
          'One or more customer tags were not found or are inactive.'
        );
      }

      await tx.customerTagAssignment.createMany({
        data: tags.map((t) => ({
          customerId: custId,
          tagId: t.id,
          assignedByEmployeeId: empId,
        })),
        skipDuplicates: true,
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerTagAssignment',
        entityId: custId,
        action: 'TAGS_ASSIGNED',
        actorEmployeeId: empId,
        newValues: { tagIds: tags.map((t) => t.id.toString()) },
      });

      const assignments = await tx.customerTagAssignment.findMany({
        where: { customerId: custId },
        include: { tag: true },
      });

      return assignments.map((a) => this.mapTagDto(a.tag));
    });
  }

  async removeTagFromCustomer(
    companyId: string | bigint,
    customerId: string | bigint,
    tagId: string | bigint,
    actorEmployeeId?: string | bigint | null
  ): Promise<void> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const tid = BigInt(String(tagId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    await prisma.$transaction(async (tx) => {
      const cust = await tx.customer.findFirst({
        where: { id: custId, companyId: cid },
        select: { id: true },
      });
      if (!cust) {
        throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
      }

      await tx.customerTagAssignment.deleteMany({
        where: { customerId: custId, tagId: tid },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerTagAssignment',
        entityId: `${custId}:${tid}`,
        action: 'TAG_REMOVED',
        actorEmployeeId: empId,
        oldValues: { tagId: tid.toString() },
      });
    });
  }
}

export const customerTagService = new CustomerTagService();
