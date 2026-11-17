/**
 * Customer Groups Management Service
 * Feature: 018-customer-management (T032)
 */

import Decimal from 'decimal.js';
import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import {
  AssignCustomerGroupSchema,
  CustomerGroupInputSchema,
  type CustomerGroupInput,
} from '../schemas/customer.schema';
import type { CustomerDto, CustomerGroupDto } from '../types/customer.types';
import { customerAuditService } from './customer-audit.service';
import { CustomerDomainError, customerService } from './customer.service';

export class CustomerGroupService {
  private mapGroupDto(row: any): CustomerGroupDto {
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      code: row.code,
      name: row.name,
      description: row.description ?? null,
      defaultPriceListId: row.defaultPriceListId ? row.defaultPriceListId.toString() : null,
      defaultPriceListName: row.defaultPriceList?.name ?? null,
      discountPercent: new Decimal(row.discountPercent.toString()).toFixed(2),
      allowCreditSales: row.allowCreditSales,
      defaultCreditLimit: new Decimal(row.defaultCreditLimit.toString()).toFixed(4),
      priority: row.priority,
      isActive: row.isActive,
      customerCount: row._count?.customers ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listGroups(
    companyId: string | bigint,
    options?: { onlyActive?: boolean; search?: string }
  ): Promise<CustomerGroupDto[]> {
    const cid = BigInt(String(companyId));
    const where: Prisma.CustomerGroupWhereInput = {
      companyId: cid,
      ...(options?.onlyActive ? { isActive: true } : {}),
    };
    if (options?.search && options.search.trim().length > 0) {
      const q = options.search.trim();
      where.OR = [
        { code: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.customerGroup.findMany({
      where,
      include: {
        defaultPriceList: { select: { id: true, name: true } },
        _count: { select: { customers: true } },
      },
      orderBy: [{ priority: 'asc' }, { name: 'asc' }],
    });

    return rows.map((r) => this.mapGroupDto(r));
  }

  async getGroupById(
    companyId: string | bigint,
    groupId: string | bigint
  ): Promise<CustomerGroupDto> {
    const cid = BigInt(String(companyId));
    const gid = BigInt(String(groupId));

    const row = await prisma.customerGroup.findFirst({
      where: { id: gid, companyId: cid },
      include: {
        defaultPriceList: { select: { id: true, name: true } },
        _count: { select: { customers: true } },
      },
    });
    if (!row) {
      throw new CustomerDomainError(`Customer group #${groupId} not found.`, 'NOT_FOUND', 404);
    }
    return this.mapGroupDto(row);
  }

  async createGroup(
    companyId: string | bigint,
    rawInput: CustomerGroupInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerGroupDto> {
    const input = CustomerGroupInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      let priceListIdBig: bigint | null = null;
      if (input.defaultPriceListId) {
        priceListIdBig = BigInt(input.defaultPriceListId);
        const pl = await tx.priceList.findFirst({
          where: { id: priceListIdBig, companyId: cid },
        });
        if (!pl) {
          throw new CustomerDomainError('Default price list not found.', 'NOT_FOUND', 404);
        }
      }

      const created = await tx.customerGroup.create({
        data: {
          companyId: cid,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          description: input.description ?? null,
          defaultPriceListId: priceListIdBig,
          discountPercent: new Decimal(input.discountPercent).toFixed(2),
          allowCreditSales: input.allowCreditSales,
          defaultCreditLimit: new Decimal(input.defaultCreditLimit).toFixed(4),
          priority: input.priority,
          isActive: input.isActive,
          createdByEmployeeId: empId,
          updatedByEmployeeId: empId,
        },
        include: {
          defaultPriceList: { select: { id: true, name: true } },
          _count: { select: { customers: true } },
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        entityType: 'CustomerGroup',
        entityId: created.id,
        action: 'GROUP_CREATED',
        actorEmployeeId: empId,
        newValues: {
          code: created.code,
          name: created.name,
          defaultPriceListId: priceListIdBig?.toString() ?? null,
          allowCreditSales: created.allowCreditSales,
        },
      });

      return this.mapGroupDto(created);
    });
  }

  async updateGroup(
    companyId: string | bigint,
    groupId: string | bigint,
    rawInput: Partial<CustomerGroupInput>,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerGroupDto> {
    const cid = BigInt(String(companyId));
    const gid = BigInt(String(groupId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const existing = await tx.customerGroup.findFirst({
        where: { id: gid, companyId: cid },
      });
      if (!existing) {
        throw new CustomerDomainError(`Customer group #${groupId} not found.`, 'NOT_FOUND', 404);
      }

      const merged = CustomerGroupInputSchema.parse({
        code: rawInput.code ?? existing.code,
        name: rawInput.name ?? existing.name,
        description:
          rawInput.description !== undefined ? rawInput.description : existing.description,
        defaultPriceListId:
          rawInput.defaultPriceListId !== undefined
            ? rawInput.defaultPriceListId
            : existing.defaultPriceListId?.toString() ?? null,
        discountPercent:
          rawInput.discountPercent ?? existing.discountPercent.toString(),
        allowCreditSales:
          rawInput.allowCreditSales ?? existing.allowCreditSales,
        defaultCreditLimit:
          rawInput.defaultCreditLimit ?? existing.defaultCreditLimit.toString(),
        priority: rawInput.priority ?? existing.priority,
        isActive: rawInput.isActive ?? existing.isActive,
      });

      let priceListIdBig: bigint | null = null;
      if (merged.defaultPriceListId) {
        priceListIdBig = BigInt(merged.defaultPriceListId);
        const pl = await tx.priceList.findFirst({
          where: { id: priceListIdBig, companyId: cid },
        });
        if (!pl) {
          throw new CustomerDomainError('Default price list not found.', 'NOT_FOUND', 404);
        }
      }

      const updated = await tx.customerGroup.update({
        where: { id: gid },
        data: {
          code: merged.code.trim().toUpperCase(),
          name: merged.name.trim(),
          description: merged.description ?? null,
          defaultPriceListId: priceListIdBig,
          discountPercent: new Decimal(merged.discountPercent).toFixed(2),
          allowCreditSales: merged.allowCreditSales,
          defaultCreditLimit: new Decimal(merged.defaultCreditLimit).toFixed(4),
          priority: merged.priority,
          isActive: merged.isActive,
          updatedByEmployeeId: empId,
        },
        include: {
          defaultPriceList: { select: { id: true, name: true } },
          _count: { select: { customers: true } },
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        entityType: 'CustomerGroup',
        entityId: gid,
        action: 'GROUP_UPDATED',
        actorEmployeeId: empId,
        oldValues: {
          name: existing.name,
          isActive: existing.isActive,
          defaultPriceListId: existing.defaultPriceListId?.toString() ?? null,
        },
        newValues: {
          name: updated.name,
          isActive: updated.isActive,
          defaultPriceListId: updated.defaultPriceListId?.toString() ?? null,
        },
      });

      return this.mapGroupDto(updated);
    });
  }

  /**
   * Prevents physical deletion when a group has ever been used by customers,
   * group history, promotions, or settings; allows deletion only when unused.
   */
  async deleteGroup(
    companyId: string | bigint,
    groupId: string | bigint,
    actorEmployeeId?: string | bigint | null
  ): Promise<void> {
    const cid = BigInt(String(companyId));
    const gid = BigInt(String(groupId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    await prisma.$transaction(async (tx) => {
      const existing = await tx.customerGroup.findFirst({
        where: { id: gid, companyId: cid },
      });
      if (!existing) {
        throw new CustomerDomainError(`Customer group #${groupId} not found.`, 'NOT_FOUND', 404);
      }

      const [custCount, histCount, promoCount, settingCount] = await Promise.all([
        tx.customer.count({ where: { companyId: cid, customerGroupId: gid } }),
        tx.customerGroupHistory.count({
          where: {
            companyId: cid,
            OR: [{ previousGroupId: gid }, { newGroupId: gid }],
          },
        }),
        tx.promotionScope.count({ where: { customerGroupId: gid } }),
        tx.customerSetting.count({ where: { companyId: cid, defaultGroupId: gid } }),
      ]);

      if (custCount > 0 || histCount > 0 || promoCount > 0 || settingCount > 0) {
        throw new CustomerDomainError(
          'Customer group has historical usage or active references and cannot be deleted. Deactivate it instead.',
          'INVALID_STATE',
          400
        );
      }

      await tx.customerGroup.delete({ where: { id: gid } });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        entityType: 'CustomerGroup',
        entityId: gid,
        action: 'GROUP_DELETED',
        actorEmployeeId: empId,
        oldValues: { code: existing.code, name: existing.name },
      });
    });
  }

  /**
   * Assigns or unassigns a customer to a group with inactive-group guard and history tracking.
   */
  async assignCustomerToGroup(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: { customerGroupId: string | null; reason?: string | null },
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerDto> {
    const input = AssignCustomerGroupSchema.parse(rawInput);
    return customerService.updateCustomer(
      companyId,
      customerId,
      {
        customerGroupId: input.customerGroupId,
        groupChangeReason: input.reason ?? 'Group assignment updated',
      },
      actorEmployeeId
    );
  }

  async listGroupCustomers(
    companyId: string | bigint,
    groupId: string | bigint,
    page = 1,
    pageSize = 25
  ) {
    return customerService.listCustomers(companyId, {
      customerGroupId: String(groupId),
      page,
      pageSize,
    });
  }
}

export const customerGroupService = new CustomerGroupService();
