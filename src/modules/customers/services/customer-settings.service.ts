/**
 * Customer Settings & Permanent Walk-in Customer Service
 * Feature: 018-customer-management (T017)
 */

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import {
  CustomerSettingsInputSchema,
  type CustomerSettingsInput,
} from '../schemas/customer.schema';
import type { CustomerSettingDto } from '../types/customer.types';
import { customerAuditService } from './customer-audit.service';

export class CustomerSettingsService {
  private mapSettingDto(row: {
    id: bigint;
    companyId: bigint;
    approvalRequired: boolean;
    phoneRequired: boolean;
    emailRequired: boolean;
    groupRequired: boolean;
    duplicatePhoneCheck: string;
    duplicateEmailCheck: string;
    duplicateTaxNumberCheck: string;
    allowDuplicateOverride: boolean;
    autoCodeEnabled: boolean;
    creditEnabled: boolean;
    creditApprovalRequired: boolean;
    addressRequiredForDelivery: boolean;
    defaultGroupId: bigint | null;
    walkinCustomerId: bigint | null;
    updatedAt: Date;
  }): CustomerSettingDto {
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      approvalRequired: row.approvalRequired,
      phoneRequired: row.phoneRequired,
      emailRequired: row.emailRequired,
      groupRequired: row.groupRequired,
      duplicatePhoneCheck: row.duplicatePhoneCheck as CustomerSettingDto['duplicatePhoneCheck'],
      duplicateEmailCheck: row.duplicateEmailCheck as CustomerSettingDto['duplicateEmailCheck'],
      duplicateTaxNumberCheck:
        row.duplicateTaxNumberCheck as CustomerSettingDto['duplicateTaxNumberCheck'],
      allowDuplicateOverride: row.allowDuplicateOverride,
      autoCodeEnabled: row.autoCodeEnabled,
      creditEnabled: row.creditEnabled,
      creditApprovalRequired: row.creditApprovalRequired,
      addressRequiredForDelivery: row.addressRequiredForDelivery,
      defaultGroupId: row.defaultGroupId ? row.defaultGroupId.toString() : null,
      walkinCustomerId: row.walkinCustomerId ? row.walkinCustomerId.toString() : null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /**
   * Ensures a permanent Walk-in Customer (`CUS-WALKIN`) exists for the company.
   */
  async ensureWalkinCustomer(
    companyId: string | bigint,
    tx?: Prisma.TransactionClient
  ): Promise<{ id: bigint; customerCode: string; name: string }> {
    const db = tx ?? prisma;
    const cid = BigInt(String(companyId));

    const existing = await db.customer.findFirst({
      where: {
        companyId: cid,
        OR: [{ isWalkin: true }, { customerCode: 'CUS-WALKIN' }],
      },
      select: { id: true, customerCode: true, name: true, isWalkin: true },
    });

    if (existing) {
      if (!existing.isWalkin) {
        await db.customer.update({
          where: { id: existing.id },
          data: {
            isWalkin: true,
            status: 'ACTIVE',
            isActive: true,
            allowCreditSales: false,
            deletedAt: null,
          },
        });
      }
      const hasDetail = await db.customerIndividualDetail.findUnique({
        where: { customerId: existing.id },
      });
      if (!hasDetail) {
        await db.customerIndividualDetail.create({
          data: {
            customerId: existing.id,
            customerType: 'INDIVIDUAL',
            firstName: 'Walk-in',
            lastName: 'Customer',
          },
        });
      }
      return { id: existing.id, customerCode: existing.customerCode, name: existing.name };
    }

    const createWalkin = async (innerTx: Prisma.TransactionClient) => {
      const created = await innerTx.customer.create({
        data: {
          companyId: cid,
          customerCode: 'CUS-WALKIN',
          customerType: 'INDIVIDUAL',
          name: 'Walk-in Customer',
          source: 'POS',
          status: 'ACTIVE',
          approvalStatus: 'NOT_REQUIRED',
          isWalkin: true,
          allowCreditSales: false,
          isActive: true,
        },
      });
      await innerTx.customerIndividualDetail.create({
        data: {
          customerId: created.id,
          customerType: 'INDIVIDUAL',
          firstName: 'Walk-in',
          lastName: 'Customer',
        },
      });
      return { id: created.id, customerCode: created.customerCode, name: created.name };
    };

    if (tx) {
      return createWalkin(tx);
    }
    return prisma.$transaction((innerTx) => createWalkin(innerTx));
  }

  /**
   * Reads or lazily initializes company-level customer_settings.
   */
  async getSettings(
    companyId: string | bigint,
    tx?: Prisma.TransactionClient
  ): Promise<CustomerSettingDto> {
    const db = tx ?? prisma;
    const cid = BigInt(String(companyId));

    const existing = await db.customerSetting.findUnique({
      where: { companyId: cid },
    });

    if (existing) {
      if (!existing.walkinCustomerId) {
        const walkin = await this.ensureWalkinCustomer(cid, db as Prisma.TransactionClient);
        const updated = await db.customerSetting.update({
          where: { id: existing.id },
          data: { walkinCustomerId: walkin.id },
        });
        return this.mapSettingDto(updated);
      }
      return this.mapSettingDto(existing);
    }

    const walkin = await this.ensureWalkinCustomer(cid, tx);
    const created = await db.customerSetting.upsert({
      where: { companyId: cid },
      update: { walkinCustomerId: walkin.id },
      create: {
        companyId: cid,
        walkinCustomerId: walkin.id,
      },
    });
    return this.mapSettingDto(created);
  }

  /**
   * Updates customer_settings and writes an immutable audit entry.
   */
  async updateSettings(
    companyId: string | bigint,
    actorEmployeeId: string | bigint,
    rawInput: CustomerSettingsInput
  ): Promise<CustomerSettingDto> {
    const input = CustomerSettingsInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const empId = BigInt(String(actorEmployeeId));

    return prisma.$transaction(async (tx) => {
      const current = await this.getSettings(cid, tx);

      let defaultGroupIdBig: bigint | null = null;
      if (input.defaultGroupId) {
        defaultGroupIdBig = BigInt(input.defaultGroupId);
        const group = await tx.customerGroup.findFirst({
          where: { id: defaultGroupIdBig, companyId: cid, isActive: true },
        });
        if (!group) {
          throw new Error('Selected default customer group does not exist or is inactive.');
        }
      }

      const updated = await tx.customerSetting.update({
        where: { companyId: cid },
        data: {
          approvalRequired: input.approvalRequired,
          phoneRequired: input.phoneRequired,
          emailRequired: input.emailRequired,
          groupRequired: input.groupRequired,
          duplicatePhoneCheck: input.duplicatePhoneCheck,
          duplicateEmailCheck: input.duplicateEmailCheck,
          duplicateTaxNumberCheck: input.duplicateTaxNumberCheck,
          allowDuplicateOverride: input.allowDuplicateOverride,
          autoCodeEnabled: input.autoCodeEnabled,
          creditEnabled: input.creditEnabled,
          creditApprovalRequired: input.creditApprovalRequired,
          addressRequiredForDelivery: input.addressRequiredForDelivery,
          defaultGroupId: defaultGroupIdBig,
          updatedByEmployeeId: empId,
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        entityType: 'CustomerSetting',
        entityId: updated.id,
        action: 'SETTINGS_UPDATED',
        actorEmployeeId: empId,
        oldValues: current as unknown as Record<string, unknown>,
        newValues: input as unknown as Record<string, unknown>,
        recordSecurityAudit: true,
      });

      return this.mapSettingDto(updated);
    });
  }
}

export const customerSettingsService = new CustomerSettingsService();
