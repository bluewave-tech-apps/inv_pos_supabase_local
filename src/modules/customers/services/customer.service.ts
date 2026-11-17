/**
 * Core Customer Management Service
 * Feature: 018-customer-management (T020, T028, T038)
 */

import Decimal from 'decimal.js';
import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import {
  ChangeCustomerStatusInputSchema,
  CreateCustomerInputSchema,
  CustomerApprovalDecisionSchema,
  CustomerListQuerySchema,
  PosCustomerSearchQuerySchema,
  UpdateCustomerInputSchema,
  type ChangeCustomerStatusInput,
  type CreateCustomerInput,
  type CustomerApprovalDecision,
  type CustomerListQuery,
  type PosCustomerSearchQuery,
  type UpdateCustomerInput,
} from '../schemas/customer.schema';
import type {
  CustomerDto,
  CustomerStatus,
  PaginatedResult,
  PosCustomerSummaryDto,
} from '../types/customer.types';
import { normalizeEmail, normalizePhone } from '../utils/customer-normalizers';
import { customerAuditService } from './customer-audit.service';
import { customerDuplicateService } from './customer-duplicate.service';
import { customerSettingsService } from './customer-settings.service';

export class CustomerDomainError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'NOT_FOUND'
      | 'VALIDATION_ERROR'
      | 'WALKIN_PROTECTED'
      | 'INVALID_STATE'
      | 'APPROVAL_REQUIRED' = 'VALIDATION_ERROR',
    public readonly status = 400
  ) {
    super(message);
    this.name = 'CustomerDomainError';
  }
}

const CUSTOMER_INCLUDE = {
  customerGroup: true,
  individualDetails: true,
  businessDetails: true,
  creditProfile: true,
  credits: {
    where: { status: { in: ['ACTIVE', 'AVAILABLE'] } },
  },
  tagAssignments: {
    include: { tag: true },
  },
} satisfies Prisma.CustomerInclude;

export class CustomerService {
  private mapCustomerDto(row: any): CustomerDto {
    const availableStoreCredit = (row.credits || []).reduce(
      (acc: Decimal, c: any) => acc.plus(new Decimal(c.remainingAmount.toString())),
      new Decimal(0)
    );

    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      customerCode: row.customerCode,
      customerType: row.customerType,
      displayName: row.name,
      customerGroupId: row.customerGroupId ? row.customerGroupId.toString() : null,
      customerGroupName: row.customerGroup?.name ?? null,
      discountPercent: row.customerGroup?.discountPercent
        ? new Decimal(row.customerGroup.discountPercent.toString()).toFixed(2)
        : '0.00',
      phone: row.phone ?? null,
      normalizedPhone: row.normalizedPhone ?? null,
      email: row.email ?? null,
      normalizedEmail: row.normalizedEmail ?? null,
      taxNumber: row.taxId ?? null,
      paymentTerms: row.creditProfile?.paymentTerms ?? row.paymentTerms ?? null,
      creditLimit: new Decimal(
        (row.creditProfile?.creditLimit ?? row.creditLimit ?? 0).toString()
      ).toFixed(4),
      allowCreditSales: Boolean(row.creditProfile?.allowCreditSales ?? row.allowCreditSales),
      isCreditHold: Boolean(row.creditProfile?.isCreditHold ?? false),
      source: row.source,
      status: row.status,
      approvalStatus: row.approvalStatus,
      approvedByEmployeeId: row.approvedByEmployeeId
        ? row.approvedByEmployeeId.toString()
        : null,
      approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
      rejectionReason: row.rejectionReason ?? null,
      mergedIntoCustomerId: row.mergedIntoCustomerId
        ? row.mergedIntoCustomerId.toString()
        : null,
      isWalkin: row.isWalkin,
      isActive: row.isActive,
      notes: row.notes ?? null,
      availableStoreCredit: availableStoreCredit.toFixed(4),
      individualDetails: row.individualDetails
        ? {
            firstName: row.individualDetails.firstName,
            lastName: row.individualDetails.lastName,
            dateOfBirth: row.individualDetails.dateOfBirth
              ? row.individualDetails.dateOfBirth.toISOString().split('T')[0]
              : null,
            nationalId: row.individualDetails.nationalId ?? null,
          }
        : null,
      businessDetails: row.businessDetails
        ? {
            legalName: row.businessDetails.legalName,
            tradeName: row.businessDetails.tradeName ?? null,
            commercialRegistrationNumber:
              row.businessDetails.commercialRegistrationNumber ?? null,
            businessType: row.businessDetails.businessType ?? null,
            website: row.businessDetails.website ?? null,
          }
        : null,
      tags: (row.tagAssignments || [])
        .filter((ta: any) => ta.tag && ta.tag.isActive)
        .map((ta: any) => ({
          id: ta.tag.id.toString(),
          companyId: ta.tag.companyId.toString(),
          tagCode: ta.tag.tagCode,
          name: ta.tag.name,
          color: ta.tag.color ?? null,
          isActive: ta.tag.isActive,
          createdAt: ta.tag.createdAt.toISOString(),
          updatedAt: ta.tag.updatedAt.toISOString(),
        })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /**
   * Create an Individual or Business customer with settings enforcement,
   * auto-code generation, duplicate protection, group defaults, and audit/outbox.
   */
  async createCustomer(
    companyId: string | bigint,
    rawInput: CreateCustomerInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerDto> {
    const input = CreateCustomerInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const settings = await customerSettingsService.getSettings(cid, tx);

      const cleanPhone = input.phone?.trim() || null;
      const cleanEmail = input.email?.trim() || null;
      const cleanTax = input.taxNumber?.trim() || null;

      if (settings.phoneRequired && !cleanPhone) {
        throw new CustomerDomainError('Phone number is required by customer settings.');
      }
      if (settings.emailRequired && !cleanEmail) {
        throw new CustomerDomainError('Email address is required by customer settings.');
      }

      const resolvedGroupIdStr = input.customerGroupId || settings.defaultGroupId || null;
      if (settings.groupRequired && !resolvedGroupIdStr) {
        throw new CustomerDomainError('Customer group is required by customer settings.');
      }

      let group: {
        id: bigint;
        isActive: boolean;
        allowCreditSales: boolean;
        defaultCreditLimit: any;
      } | null = null;
      if (resolvedGroupIdStr) {
        group = await tx.customerGroup.findFirst({
          where: { id: BigInt(resolvedGroupIdStr), companyId: cid },
          select: {
            id: true,
            isActive: true,
            allowCreditSales: true,
            defaultCreditLimit: true,
          },
        });
        if (!group) {
          throw new CustomerDomainError('Customer group not found.', 'NOT_FOUND', 404);
        }
        if (!group.isActive) {
          throw new CustomerDomainError('Cannot assign a new customer to an inactive group.');
        }
      }

      await customerDuplicateService.enforceOrThrowInTx(
        tx,
        {
          companyId: cid,
          actorEmployeeId: empId,
          phone: cleanPhone,
          email: cleanEmail,
          taxNumber: cleanTax,
          commercialRegistrationNumber:
            input.businessDetails?.commercialRegistrationNumber ?? null,
          duplicateOverride: input.duplicateOverride,
        },
        settings
      );

      let customerCode = input.customerCode?.trim() || null;
      if (!customerCode) {
        if (!settings.autoCodeEnabled) {
          throw new CustomerDomainError(
            'Customer code is required when auto-code generation is disabled.'
          );
        }
        customerCode = await documentSequenceService.nextNumber(
          {
            companyId: cid,
            documentType: 'CUSTOMER',
            prefix: 'CUS',
            paddingLength: 6,
            yearlyReset: false,
          },
          tx
        );
      }

      const approvalStatus = settings.approvalRequired ? 'PENDING' : 'NOT_REQUIRED';
      const allowCredit = Boolean(settings.creditEnabled && group?.allowCreditSales);
      const defaultLimit = allowCredit
        ? new Decimal(group?.defaultCreditLimit?.toString() ?? '0')
        : new Decimal('0');

      const created = await tx.customer.create({
        data: {
          companyId: cid,
          customerGroupId: group?.id ?? null,
          customerCode,
          customerType: input.customerType,
          name: input.displayName.trim(),
          phone: cleanPhone,
          normalizedPhone: normalizePhone(cleanPhone),
          email: cleanEmail,
          normalizedEmail: normalizeEmail(cleanEmail),
          taxId: cleanTax,
          source: input.source,
          status: 'ACTIVE',
          approvalStatus,
          allowCreditSales: allowCredit,
          creditLimit: defaultLimit.toFixed(4),
          isActive: true,
          notes: input.notes ?? null,
          createdByEmployeeId: empId,
          updatedByEmployeeId: empId,
        },
      });

      if (input.customerType === 'INDIVIDUAL' && input.individualDetails) {
        await tx.customerIndividualDetail.create({
          data: {
            customerId: created.id,
            customerType: 'INDIVIDUAL',
            firstName: input.individualDetails.firstName.trim(),
            lastName: input.individualDetails.lastName.trim(),
            dateOfBirth: input.individualDetails.dateOfBirth
              ? new Date(input.individualDetails.dateOfBirth)
              : null,
            nationalId: input.individualDetails.nationalId?.trim() || null,
          },
        });
      } else if (input.customerType === 'BUSINESS' && input.businessDetails) {
        await tx.customerBusinessDetail.create({
          data: {
            customerId: created.id,
            customerType: 'BUSINESS',
            legalName: input.businessDetails.legalName.trim(),
            tradeName: input.businessDetails.tradeName?.trim() || null,
            commercialRegistrationNumber:
              input.businessDetails.commercialRegistrationNumber?.trim() || null,
            businessType: input.businessDetails.businessType?.trim() || null,
            website: input.businessDetails.website?.trim() || null,
          },
        });
      }

      if (group) {
        await tx.customerGroupHistory.create({
          data: {
            companyId: cid,
            customerId: created.id,
            previousGroupId: null,
            newGroupId: group.id,
            changedByEmployeeId: empId,
            reason: 'Initial group assignment',
          },
        });

        if (allowCredit && defaultLimit.greaterThan(0)) {
          const company = await tx.company.findUniqueOrThrow({
            where: { id: cid },
            select: { defaultCurrencyId: true },
          });
          await tx.customerCreditProfile.create({
            data: {
              companyId: cid,
              customerId: created.id,
              allowCreditSales: true,
              creditLimit: defaultLimit.toFixed(4),
              currencyId: company.defaultCurrencyId,
              updatedByEmployeeId: empId,
            },
          });
        }
      }

      if (input.tagIds && input.tagIds.length > 0) {
        const tagBigIds = Array.from(new Set(input.tagIds)).map((id) => BigInt(id));
        const validTags = await tx.customerTag.findMany({
          where: { id: { in: tagBigIds }, companyId: cid, isActive: true },
          select: { id: true },
        });
        if (validTags.length > 0) {
          await tx.customerTagAssignment.createMany({
            data: validTags.map((t) => ({
              customerId: created.id,
              tagId: t.id,
              assignedByEmployeeId: empId,
            })),
            skipDuplicates: true,
          });
        }
      }

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: created.id,
        entityType: 'Customer',
        entityId: created.id,
        action: 'CREATED',
        actorEmployeeId: empId,
        newValues: {
          customerCode: created.customerCode,
          customerType: created.customerType,
          displayName: created.name,
          status: created.status,
          approvalStatus: created.approvalStatus,
        },
        domainEvent: {
          eventType: 'customer.created',
          aggregateType: 'Customer',
          aggregateId: created.id.toString(),
          payload: {
            companyId: cid.toString(),
            customerId: created.id.toString(),
            customerCode: created.customerCode,
            customerType: created.customerType,
            status: created.status,
            approvalStatus: created.approvalStatus,
            newGroupId: group?.id.toString() ?? null,
            actorEmployeeId: empId ? empId.toString() : null,
          },
        },
      });

      const full = await tx.customer.findUniqueOrThrow({
        where: { id: created.id },
        include: CUSTOMER_INCLUDE,
      });

      return this.mapCustomerDto(full);
    });
  }

  /**
   * Update customer profile, subtype details, group assignment, and tags.
   */
  async updateCustomer(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: UpdateCustomerInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerDto> {
    const input = UpdateCustomerInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const existing = await tx.customer.findFirst({
        where: { id: custId, companyId: cid },
        include: { individualDetails: true, businessDetails: true },
      });
      if (!existing) {
        throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
      }
      if (existing.status === 'MERGED') {
        throw new CustomerDomainError(
          'Merged customers are read-only and cannot be edited.',
          'INVALID_STATE',
          400
        );
      }

      const settings = await customerSettingsService.getSettings(cid, tx);

      const nextPhone =
        input.phone !== undefined ? input.phone?.trim() || null : existing.phone;
      const nextEmail =
        input.email !== undefined ? input.email?.trim() || null : existing.email;
      const nextTax =
        input.taxNumber !== undefined ? input.taxNumber?.trim() || null : existing.taxId;
      const nextCr =
        input.businessDetails?.commercialRegistrationNumber !== undefined
          ? input.businessDetails.commercialRegistrationNumber?.trim() || null
          : existing.businessDetails?.commercialRegistrationNumber ?? null;

      if (!existing.isWalkin) {
        if (settings.phoneRequired && !nextPhone) {
          throw new CustomerDomainError('Phone number is required by customer settings.');
        }
        if (settings.emailRequired && !nextEmail) {
          throw new CustomerDomainError('Email address is required by customer settings.');
        }

        await customerDuplicateService.enforceOrThrowInTx(
          tx,
          {
            companyId: cid,
            actorEmployeeId: empId,
            excludeCustomerId: custId,
            phone: nextPhone,
            email: nextEmail,
            taxNumber: nextTax,
            commercialRegistrationNumber: nextCr,
            duplicateOverride: input.duplicateOverride,
          },
          settings
        );
      }

      let nextGroupId = existing.customerGroupId;
      let groupChanged = false;
      if (input.customerGroupId !== undefined) {
        const targetGroupId = input.customerGroupId ? BigInt(input.customerGroupId) : null;
        if (settings.groupRequired && !targetGroupId && !existing.isWalkin) {
          throw new CustomerDomainError('Customer group is required by customer settings.');
        }
        if (targetGroupId !== existing.customerGroupId) {
          if (targetGroupId) {
            const grp = await tx.customerGroup.findFirst({
              where: { id: targetGroupId, companyId: cid },
            });
            if (!grp) {
              throw new CustomerDomainError('Customer group not found.', 'NOT_FOUND', 404);
            }
            if (!grp.isActive) {
              throw new CustomerDomainError('Cannot assign customer to an inactive group.');
            }
          }
          nextGroupId = targetGroupId;
          groupChanged = true;
        }
      }

      const updated = await tx.customer.update({
        where: { id: custId },
        data: {
          ...(input.displayName !== undefined ? { name: input.displayName.trim() } : {}),
          ...(input.customerGroupId !== undefined ? { customerGroupId: nextGroupId } : {}),
          ...(input.phone !== undefined
            ? { phone: nextPhone, normalizedPhone: normalizePhone(nextPhone) }
            : {}),
          ...(input.email !== undefined
            ? { email: nextEmail, normalizedEmail: normalizeEmail(nextEmail) }
            : {}),
          ...(input.taxNumber !== undefined ? { taxId: nextTax } : {}),
          ...(input.source !== undefined ? { source: input.source } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          updatedByEmployeeId: empId,
        },
      });

      if (existing.customerType === 'INDIVIDUAL' && input.individualDetails) {
        await tx.customerIndividualDetail.update({
          where: { customerId: custId },
          data: {
            ...(input.individualDetails.firstName !== undefined
              ? { firstName: input.individualDetails.firstName.trim() }
              : {}),
            ...(input.individualDetails.lastName !== undefined
              ? { lastName: input.individualDetails.lastName.trim() }
              : {}),
            ...(input.individualDetails.dateOfBirth !== undefined
              ? {
                  dateOfBirth: input.individualDetails.dateOfBirth
                    ? new Date(input.individualDetails.dateOfBirth)
                    : null,
                }
              : {}),
            ...(input.individualDetails.nationalId !== undefined
              ? { nationalId: input.individualDetails.nationalId?.trim() || null }
              : {}),
          },
        });
      } else if (existing.customerType === 'BUSINESS' && input.businessDetails) {
        await tx.customerBusinessDetail.update({
          where: { customerId: custId },
          data: {
            ...(input.businessDetails.legalName !== undefined
              ? { legalName: input.businessDetails.legalName.trim() }
              : {}),
            ...(input.businessDetails.tradeName !== undefined
              ? { tradeName: input.businessDetails.tradeName?.trim() || null }
              : {}),
            ...(input.businessDetails.commercialRegistrationNumber !== undefined
              ? {
                  commercialRegistrationNumber:
                    input.businessDetails.commercialRegistrationNumber?.trim() || null,
                }
              : {}),
            ...(input.businessDetails.businessType !== undefined
              ? { businessType: input.businessDetails.businessType?.trim() || null }
              : {}),
            ...(input.businessDetails.website !== undefined
              ? { website: input.businessDetails.website?.trim() || null }
              : {}),
          },
        });
      }

      if (groupChanged) {
        await tx.customerGroupHistory.create({
          data: {
            companyId: cid,
            customerId: custId,
            previousGroupId: existing.customerGroupId,
            newGroupId: nextGroupId,
            changedByEmployeeId: empId,
            reason: input.groupChangeReason ?? 'Customer profile update',
          },
        });

        await customerAuditService.recordInTx(tx, {
          companyId: cid,
          customerId: custId,
          entityType: 'Customer',
          entityId: custId,
          action: 'GROUP_CHANGED',
          actorEmployeeId: empId,
          oldValues: {
            customerGroupId: existing.customerGroupId?.toString() ?? null,
          },
          newValues: {
            customerGroupId: nextGroupId?.toString() ?? null,
          },
          reason: input.groupChangeReason ?? null,
          domainEvent: {
            eventType: 'customer.group_changed',
            aggregateType: 'Customer',
            aggregateId: custId.toString(),
            payload: {
              companyId: cid.toString(),
              customerId: custId.toString(),
              customerCode: existing.customerCode,
              customerType: existing.customerType,
              status: updated.status,
              previousGroupId: existing.customerGroupId?.toString() ?? null,
              newGroupId: nextGroupId?.toString() ?? null,
              actorEmployeeId: empId ? empId.toString() : null,
              reason: input.groupChangeReason ?? null,
            },
          },
        });
      }

      if (input.tagIds !== undefined) {
        await tx.customerTagAssignment.deleteMany({
          where: { customerId: custId },
        });
        if (input.tagIds.length > 0) {
          const tagBigIds = Array.from(new Set(input.tagIds)).map((id) => BigInt(id));
          const validTags = await tx.customerTag.findMany({
            where: { id: { in: tagBigIds }, companyId: cid, isActive: true },
            select: { id: true },
          });
          if (validTags.length > 0) {
            await tx.customerTagAssignment.createMany({
              data: validTags.map((t) => ({
                customerId: custId,
                tagId: t.id,
                assignedByEmployeeId: empId,
              })),
              skipDuplicates: true,
            });
          }
        }
      }

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'Customer',
        entityId: custId,
        action: 'UPDATED',
        actorEmployeeId: empId,
        oldValues: {
          displayName: existing.name,
          customerGroupId: existing.customerGroupId?.toString() ?? null,
          taxId: existing.taxId,
        },
        newValues: {
          displayName: updated.name,
          customerGroupId: updated.customerGroupId?.toString() ?? null,
          taxId: updated.taxId,
        },
        domainEvent: {
          eventType: 'customer.updated',
          aggregateType: 'Customer',
          aggregateId: custId.toString(),
          payload: {
            companyId: cid.toString(),
            customerId: custId.toString(),
            customerCode: updated.customerCode,
            customerType: updated.customerType,
            status: updated.status,
            approvalStatus: updated.approvalStatus,
            actorEmployeeId: empId ? empId.toString() : null,
          },
        },
      });

      const full = await tx.customer.findUniqueOrThrow({
        where: { id: custId },
        include: CUSTOMER_INCLUDE,
      });

      return this.mapCustomerDto(full);
    });
  }

  /**
   * Fetch single customer by ID within company.
   */
  async getCustomerById(
    companyId: string | bigint,
    customerId: string | bigint
  ): Promise<CustomerDto> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));

    const row = await prisma.customer.findFirst({
      where: { id: custId, companyId: cid },
      include: CUSTOMER_INCLUDE,
    });

    if (!row) {
      throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
    }

    return this.mapCustomerDto(row);
  }

  /**
   * Paginated directory search across code, display name, legal name, phone, email, tax number, and CR number.
   */
  async listCustomers(
    companyId: string | bigint,
    rawQuery?: Partial<CustomerListQuery>
  ): Promise<PaginatedResult<CustomerDto>> {
    const query = CustomerListQuerySchema.parse(rawQuery ?? {});
    const cid = BigInt(String(companyId));

    const where: Prisma.CustomerWhereInput = {
      companyId: cid,
      ...(query.customerType ? { customerType: query.customerType } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.approvalStatus ? { approvalStatus: query.approvalStatus } : {}),
      ...(query.customerGroupId ? { customerGroupId: BigInt(query.customerGroupId) } : {}),
      ...(query.tagId
        ? { tagAssignments: { some: { tagId: BigInt(query.tagId) } } }
        : {}),
      ...(query.isCreditHold !== undefined
        ? { creditProfile: { isCreditHold: query.isCreditHold } }
        : {}),
    };

    if (query.search && query.search.trim().length > 0) {
      const q = query.search.trim();
      const normPhone = normalizePhone(q);
      where.OR = [
        { customerCode: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        ...(normPhone ? [{ normalizedPhone: { contains: normPhone } }] : []),
        { email: { contains: q, mode: 'insensitive' } },
        { normalizedEmail: { contains: q.toLowerCase() } },
        { taxId: { contains: q, mode: 'insensitive' } },
        {
          businessDetails: {
            OR: [
              { legalName: { contains: q, mode: 'insensitive' } },
              { tradeName: { contains: q, mode: 'insensitive' } },
              { commercialRegistrationNumber: { contains: q, mode: 'insensitive' } },
            ],
          },
        },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;

    const [total, rows] = await Promise.all([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        include: CUSTOMER_INCLUDE,
        orderBy: [{ isWalkin: 'desc' }, { updatedAt: 'desc' }, { id: 'desc' }],
        skip,
        take: query.pageSize,
      }),
    ]);

    return {
      items: rows.map((r) => this.mapCustomerDto(r)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  /**
   * Lightweight POS customer lookup (`GET /api/customers/search`).
   * Zero document, note, or history joins for sub-second terminal selection.
   */
  async searchCustomersForPos(
    companyId: string | bigint,
    rawQuery?: Partial<PosCustomerSearchQuery>
  ): Promise<PosCustomerSummaryDto[]> {
    const query = PosCustomerSearchQuerySchema.parse(rawQuery ?? {});
    const cid = BigInt(String(companyId));

    // Ensure Walk-in Customer exists so POS always finds CUS-WALKIN
    await customerSettingsService.ensureWalkinCustomer(cid);

    const where: Prisma.CustomerWhereInput = {
      companyId: cid,
      status: 'ACTIVE',
      approvalStatus: { in: ['NOT_REQUIRED', 'APPROVED'] },
      deletedAt: null,
    };

    if (query.q && query.q.trim().length > 0) {
      const q = query.q.trim();
      const normPhone = normalizePhone(q);
      where.OR = [
        { customerCode: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        ...(normPhone ? [{ normalizedPhone: { contains: normPhone } }] : []),
        { email: { contains: q, mode: 'insensitive' } },
        { taxId: { contains: q, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.customer.findMany({
      where,
      select: {
        id: true,
        customerCode: true,
        name: true,
        customerType: true,
        phone: true,
        email: true,
        customerGroupId: true,
        customerGroup: {
          select: { name: true, discountPercent: true },
        },
        status: true,
        approvalStatus: true,
        isWalkin: true,
        allowCreditSales: true,
        creditLimit: true,
        creditProfile: {
          select: {
            allowCreditSales: true,
            isCreditHold: true,
            creditLimit: true,
          },
        },
        credits: {
          where: { status: { in: ['ACTIVE', 'AVAILABLE'] } },
          select: { remainingAmount: true },
        },
      },
      orderBy: [{ isWalkin: 'desc' }, { name: 'asc' }],
      take: query.limit,
    });

    return rows.map((r) => {
      const storeCredit = r.credits.reduce(
        (acc, c) => acc.plus(c.remainingAmount.toString()),
        new Decimal(0)
      );
      const limit = new Decimal(
        (r.creditProfile?.creditLimit ?? r.creditLimit ?? 0).toString()
      );
      return {
        id: r.id.toString(),
        customerCode: r.customerCode,
        displayName: r.name,
        customerType: r.customerType,
        phone: r.phone ?? null,
        email: r.email ?? null,
        customerGroupId: r.customerGroupId ? r.customerGroupId.toString() : null,
        customerGroupName: r.customerGroup?.name ?? null,
        discountPercent: r.customerGroup?.discountPercent
          ? new Decimal(r.customerGroup.discountPercent.toString()).toFixed(2)
          : '0.00',
        status: r.status,
        approvalStatus: r.approvalStatus,
        isWalkin: r.isWalkin,
        allowCreditSales: Boolean(r.creditProfile?.allowCreditSales ?? r.allowCreditSales),
        isCreditHold: Boolean(r.creditProfile?.isCreditHold ?? false),
        availableCredit: limit.toFixed(4),
        availableStoreCredit: storeCredit.toFixed(4),
      };
    });
  }

  /**
   * Lifecycle status transitions: ACTIVATE, DEACTIVATE, BLOCK, UNBLOCK, ARCHIVE.
   */
  async changeCustomerStatus(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: ChangeCustomerStatusInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerDto> {
    const input = ChangeCustomerStatusInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const existing = await tx.customer.findFirst({
        where: { id: custId, companyId: cid },
      });
      if (!existing) {
        throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
      }
      if (existing.isWalkin && input.action !== 'ACTIVATE') {
        throw new CustomerDomainError(
          'Permanent Walk-in Customer cannot be deactivated, blocked, or archived.',
          'WALKIN_PROTECTED',
          400
        );
      }
      if (existing.status === 'MERGED') {
        throw new CustomerDomainError(
          'Merged customer status is terminal and cannot be changed.',
          'INVALID_STATE',
          400
        );
      }

      let targetStatus: CustomerStatus;
      let deletedAt: Date | null = existing.deletedAt;

      switch (input.action) {
        case 'ACTIVATE':
        case 'UNBLOCK':
          targetStatus = 'ACTIVE';
          deletedAt = null;
          break;
        case 'DEACTIVATE':
          targetStatus = 'INACTIVE';
          break;
        case 'BLOCK':
          targetStatus = 'BLOCKED';
          break;
        case 'ARCHIVE':
          targetStatus = 'INACTIVE';
          deletedAt = new Date();
          break;
      }

      const updated = await tx.customer.update({
        where: { id: custId },
        data: {
          status: targetStatus,
          isActive: targetStatus === 'ACTIVE',
          deletedAt,
          updatedByEmployeeId: empId,
        },
        include: CUSTOMER_INCLUDE,
      });

      const eventType =
        input.action === 'BLOCK'
          ? ('customer.blocked' as const)
          : input.action === 'UNBLOCK'
            ? ('customer.unblocked' as const)
            : ('customer.updated' as const);

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'Customer',
        entityId: custId,
        action: `STATUS_${input.action}`,
        actorEmployeeId: empId,
        oldValues: { status: existing.status, isActive: existing.isActive },
        newValues: { status: targetStatus, isActive: targetStatus === 'ACTIVE' },
        reason: input.reason ?? null,
        recordSecurityAudit: input.action === 'BLOCK' || input.action === 'UNBLOCK',
        domainEvent: {
          eventType,
          aggregateType: 'Customer',
          aggregateId: custId.toString(),
          payload: {
            companyId: cid.toString(),
            customerId: custId.toString(),
            customerCode: updated.customerCode,
            customerType: updated.customerType,
            status: updated.status,
            actorEmployeeId: empId ? empId.toString() : null,
            reason: input.reason ?? null,
          },
        },
      });

      return this.mapCustomerDto(updated);
    });
  }

  /**
   * Approve or reject a PENDING customer registration.
   */
  async decideCustomerApproval(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: CustomerApprovalDecision,
    actorEmployeeId: string | bigint
  ): Promise<CustomerDto> {
    const input = CustomerApprovalDecisionSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId = BigInt(String(actorEmployeeId));

    return prisma.$transaction(async (tx) => {
      const existing = await tx.customer.findFirst({
        where: { id: custId, companyId: cid },
      });
      if (!existing) {
        throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
      }
      if (existing.approvalStatus !== 'PENDING') {
        throw new CustomerDomainError(
          `Customer approval status is ${existing.approvalStatus}, not PENDING.`,
          'INVALID_STATE',
          400
        );
      }

      const nextApprovalStatus = input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      const updated = await tx.customer.update({
        where: { id: custId },
        data: {
          approvalStatus: nextApprovalStatus,
          approvedByEmployeeId: empId,
          approvedAt: new Date(),
          rejectionReason: input.decision === 'REJECT' ? input.reason ?? 'Rejected' : null,
          updatedByEmployeeId: empId,
        },
        include: CUSTOMER_INCLUDE,
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'Customer',
        entityId: custId,
        action: input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
        actorEmployeeId: empId,
        oldValues: { approvalStatus: existing.approvalStatus },
        newValues: { approvalStatus: nextApprovalStatus },
        reason: input.reason ?? null,
        recordSecurityAudit: true,
        domainEvent: {
          eventType: input.decision === 'APPROVE' ? 'customer.approved' : 'customer.rejected',
          aggregateType: 'Customer',
          aggregateId: custId.toString(),
          payload: {
            companyId: cid.toString(),
            customerId: custId.toString(),
            customerCode: updated.customerCode,
            customerType: updated.customerType,
            status: updated.status,
            approvalStatus: nextApprovalStatus,
            actorEmployeeId: empId.toString(),
            reason: input.reason ?? null,
          },
        },
      });

      return this.mapCustomerDto(updated);
    });
  }

  /**
   * Validates that a customer is eligible to participate in a new POS/Sales/Channel transaction.
   */
  async assertCustomerEligibleForTransaction(
    companyId: string | bigint,
    customerId: string | bigint,
    tx?: Prisma.TransactionClient
  ): Promise<CustomerDto> {
    const db = tx ?? prisma;
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));

    const row = await db.customer.findFirst({
      where: { id: custId, companyId: cid },
      include: CUSTOMER_INCLUDE,
    });
    if (!row) {
      throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
    }

    if (row.status !== 'ACTIVE' || !row.isActive || row.deletedAt !== null) {
      throw new CustomerDomainError(
        `Customer ${row.customerCode} is ${row.status} and cannot transact.`,
        'INVALID_STATE',
        400
      );
    }

    if (row.approvalStatus === 'PENDING' || row.approvalStatus === 'REJECTED') {
      throw new CustomerDomainError(
        `Customer ${row.customerCode} has approval status ${row.approvalStatus} and cannot transact.`,
        'APPROVAL_REQUIRED',
        400
      );
    }

    return this.mapCustomerDto(row);
  }
}

export const customerService = new CustomerService();
