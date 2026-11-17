/**
 * Customer Contacts Service
 * Feature: 018-customer-management (T047)
 */

import { prisma } from '@/lib/db/prisma';
import {
  CustomerContactInputSchema,
  type CustomerContactInput,
} from '../schemas/customer.schema';
import type { CustomerContactDto } from '../types/customer.types';
import { customerAuditService } from './customer-audit.service';
import { CustomerDomainError } from './customer.service';

export class CustomerContactService {
  private mapContactDto(row: any): CustomerContactDto {
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      customerId: row.customerId.toString(),
      contactName: row.contactName,
      jobTitle: row.jobTitle ?? null,
      phone: row.phone ?? null,
      email: row.email ?? null,
      isPrimary: row.isPrimary,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listContacts(
    companyId: string | bigint,
    customerId: string | bigint,
    includeInactive = false
  ): Promise<CustomerContactDto[]> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));

    const rows = await prisma.customerContact.findMany({
      where: {
        companyId: cid,
        customerId: custId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ isPrimary: 'desc' }, { id: 'asc' }],
    });

    return rows.map((r) => this.mapContactDto(r));
  }

  async addContact(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: CustomerContactInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerContactDto> {
    const input = CustomerContactInputSchema.parse(rawInput);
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

      if (input.isPrimary && input.isActive) {
        await tx.customerContact.updateMany({
          where: { companyId: cid, customerId: custId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const created = await tx.customerContact.create({
        data: {
          companyId: cid,
          customerId: custId,
          contactName: input.contactName.trim(),
          jobTitle: input.jobTitle?.trim() || null,
          phone: input.phone?.trim() || null,
          email: input.email?.trim() || null,
          isPrimary: input.isPrimary && input.isActive,
          isActive: input.isActive,
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerContact',
        entityId: created.id,
        action: 'CONTACT_ADDED',
        actorEmployeeId: empId,
        newValues: { contactName: created.contactName, isPrimary: created.isPrimary },
      });

      return this.mapContactDto(created);
    });
  }

  async updateContact(
    companyId: string | bigint,
    customerId: string | bigint,
    contactId: string | bigint,
    rawInput: Partial<CustomerContactInput>,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerContactDto> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const contId = BigInt(String(contactId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const existing = await tx.customerContact.findFirst({
        where: { id: contId, companyId: cid, customerId: custId },
      });
      if (!existing) {
        throw new CustomerDomainError(`Contact #${contactId} not found.`, 'NOT_FOUND', 404);
      }

      const merged = CustomerContactInputSchema.parse({
        contactName: rawInput.contactName ?? existing.contactName,
        jobTitle: rawInput.jobTitle !== undefined ? rawInput.jobTitle : existing.jobTitle,
        phone: rawInput.phone !== undefined ? rawInput.phone : existing.phone,
        email: rawInput.email !== undefined ? rawInput.email : existing.email,
        isPrimary: rawInput.isPrimary ?? existing.isPrimary,
        isActive: rawInput.isActive ?? existing.isActive,
      });

      const effectivePrimary = merged.isPrimary && merged.isActive;
      if (effectivePrimary) {
        await tx.customerContact.updateMany({
          where: {
            companyId: cid,
            customerId: custId,
            isPrimary: true,
            id: { not: contId },
          },
          data: { isPrimary: false },
        });
      }

      const updated = await tx.customerContact.update({
        where: { id: contId },
        data: {
          contactName: merged.contactName.trim(),
          jobTitle: merged.jobTitle?.trim() || null,
          phone: merged.phone?.trim() || null,
          email: merged.email?.trim() || null,
          isPrimary: effectivePrimary,
          isActive: merged.isActive,
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerContact',
        entityId: contId,
        action: 'CONTACT_UPDATED',
        actorEmployeeId: empId,
        newValues: { contactName: updated.contactName, isPrimary: updated.isPrimary, isActive: updated.isActive },
      });

      return this.mapContactDto(updated);
    });
  }
}

export const customerContactService = new CustomerContactService();
