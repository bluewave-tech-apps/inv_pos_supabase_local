/**
 * Customer Duplicate Detection & Concurrency-Safe Advisory Lock Service
 * Feature: 018-customer-management (T027)
 */

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import type {
  CustomerSettingDto,
  DuplicateCheckPolicy,
  DuplicateCheckResult,
  DuplicateMatchItem,
} from '../types/customer.types';
import {
  normalizeEmail,
  normalizeIdentifier,
  normalizePhone,
} from '../utils/customer-normalizers';
import { customerAuthService } from './customer-auth.service';
import { customerAuditService } from './customer-audit.service';

export class CustomerDuplicateError extends Error {
  public readonly status = 409;

  constructor(
    message: string,
    public readonly code: 'DUPLICATE_BLOCKED' | 'DUPLICATE_WARNING',
    public readonly details: DuplicateCheckResult
  ) {
    super(message);
    this.name = 'CustomerDuplicateError';
  }
}

export interface DuplicateCheckInput {
  companyId: bigint | string;
  excludeCustomerId?: bigint | string | null;
  phone?: string | null;
  email?: string | null;
  taxNumber?: string | null;
  commercialRegistrationNumber?: string | null;
}

export class CustomerDuplicateService {
  /**
   * Acquires deterministic transaction-scoped PostgreSQL advisory locks for
   * normalized identifiers to prevent concurrent duplicate submission races.
   */
  async acquireIdentifierLocks(
    tx: Prisma.TransactionClient,
    input: DuplicateCheckInput
  ): Promise<void> {
    const cid = String(input.companyId);
    const lockKeys: string[] = [];

    const normPhone = normalizePhone(input.phone);
    if (normPhone) lockKeys.push(`cust_dup_${cid}_phone_${normPhone}`);

    const normEmail = normalizeEmail(input.email);
    if (normEmail) lockKeys.push(`cust_dup_${cid}_email_${normEmail}`);

    const normTax = normalizeIdentifier(input.taxNumber);
    if (normTax) lockKeys.push(`cust_dup_${cid}_tax_${normTax}`);

    const normCr = normalizeIdentifier(input.commercialRegistrationNumber);
    if (normCr) lockKeys.push(`cust_dup_${cid}_cr_${normCr}`);

    lockKeys.sort();
    for (const key of lockKeys) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    }
  }

  /**
   * Checks for duplicate phone, email, tax number, and CR number.
   * Identical display/personal names are explicitly NOT flagged as duplicates.
   * Excludes `isWalkin = true` (`CUS-WALKIN`) and `status = 'MERGED'`.
   */
  async checkDuplicates(
    input: DuplicateCheckInput,
    settings: CustomerSettingDto,
    tx?: Prisma.TransactionClient
  ): Promise<DuplicateCheckResult> {
    const db = tx ?? prisma;
    const cid = BigInt(String(input.companyId));
    const excludeId = input.excludeCustomerId ? BigInt(String(input.excludeCustomerId)) : null;

    const normPhone =
      settings.duplicatePhoneCheck !== 'DISABLED' ? normalizePhone(input.phone) : null;
    const normEmail =
      settings.duplicateEmailCheck !== 'DISABLED' ? normalizeEmail(input.email) : null;
    const normTax =
      settings.duplicateTaxNumberCheck !== 'DISABLED'
        ? normalizeIdentifier(input.taxNumber)
        : null;
    const normCr =
      settings.duplicateTaxNumberCheck !== 'DISABLED'
        ? normalizeIdentifier(input.commercialRegistrationNumber)
        : null;

    const orClauses: Prisma.CustomerWhereInput[] = [];
    if (normPhone) orClauses.push({ normalizedPhone: normPhone });
    if (normEmail) orClauses.push({ normalizedEmail: normEmail });
    if (normTax) orClauses.push({ taxId: { equals: input.taxNumber!.trim(), mode: 'insensitive' } });
    if (normCr) {
      orClauses.push({
        businessDetails: {
          commercialRegistrationNumber: {
            equals: input.commercialRegistrationNumber!.trim(),
            mode: 'insensitive',
          },
        },
      });
    }

    if (orClauses.length === 0) {
      return {
        hasMatches: false,
        blockingFields: [],
        warningFields: [],
        matches: [],
      };
    }

    const candidates = await db.customer.findMany({
      where: {
        companyId: cid,
        isWalkin: false,
        status: { not: 'MERGED' },
        ...(excludeId ? { id: { not: excludeId } } : {}),
        OR: orClauses,
      },
      include: {
        businessDetails: { select: { commercialRegistrationNumber: true } },
      },
      take: 25,
    });

    const matches: DuplicateMatchItem[] = [];
    const blockingSet = new Set<string>();
    const warningSet = new Set<string>();

    const policySeverity = (p: DuplicateCheckPolicy) =>
      p === 'BLOCK' ? 2 : p === 'WARNING' ? 1 : 0;

    for (const c of candidates) {
      const matchedFields: DuplicateMatchItem['matchedFields'] = [];
      let maxPolicy: DuplicateCheckPolicy = 'DISABLED';

      if (normPhone && c.normalizedPhone === normPhone) {
        matchedFields.push('phone');
        if (policySeverity(settings.duplicatePhoneCheck) > policySeverity(maxPolicy)) {
          maxPolicy = settings.duplicatePhoneCheck;
        }
        if (settings.duplicatePhoneCheck === 'BLOCK') blockingSet.add('phone');
        else if (settings.duplicatePhoneCheck === 'WARNING') warningSet.add('phone');
      }

      if (normEmail && c.normalizedEmail === normEmail) {
        matchedFields.push('email');
        if (policySeverity(settings.duplicateEmailCheck) > policySeverity(maxPolicy)) {
          maxPolicy = settings.duplicateEmailCheck;
        }
        if (settings.duplicateEmailCheck === 'BLOCK') blockingSet.add('email');
        else if (settings.duplicateEmailCheck === 'WARNING') warningSet.add('email');
      }

      if (normTax && normalizeIdentifier(c.taxId) === normTax) {
        matchedFields.push('taxNumber');
        if (policySeverity(settings.duplicateTaxNumberCheck) > policySeverity(maxPolicy)) {
          maxPolicy = settings.duplicateTaxNumberCheck;
        }
        if (settings.duplicateTaxNumberCheck === 'BLOCK') blockingSet.add('taxNumber');
        else if (settings.duplicateTaxNumberCheck === 'WARNING') warningSet.add('taxNumber');
      }

      if (
        normCr &&
        normalizeIdentifier(c.businessDetails?.commercialRegistrationNumber) === normCr
      ) {
        matchedFields.push('commercialRegistrationNumber');
        if (policySeverity(settings.duplicateTaxNumberCheck) > policySeverity(maxPolicy)) {
          maxPolicy = settings.duplicateTaxNumberCheck;
        }
        if (settings.duplicateTaxNumberCheck === 'BLOCK') {
          blockingSet.add('commercialRegistrationNumber');
        } else if (settings.duplicateTaxNumberCheck === 'WARNING') {
          warningSet.add('commercialRegistrationNumber');
        }
      }

      if (matchedFields.length > 0) {
        matches.push({
          customerId: c.id.toString(),
          customerCode: c.customerCode,
          displayName: c.name,
          customerType: c.customerType,
          status: c.status,
          matchedFields,
          policy: maxPolicy,
        });
      }
    }

    return {
      hasMatches: matches.length > 0,
      blockingFields: Array.from(blockingSet),
      warningFields: Array.from(warningSet),
      matches,
    };
  }

  /**
   * Enforces duplicate policies inside a transaction, validating authorized override
   * when WARNING matches are encountered and recording audit + domain event.
   */
  async enforceOrThrowInTx(
    tx: Prisma.TransactionClient,
    params: {
      companyId: bigint | string;
      actorEmployeeId?: bigint | string | null;
      excludeCustomerId?: bigint | string | null;
      phone?: string | null;
      email?: string | null;
      taxNumber?: string | null;
      commercialRegistrationNumber?: string | null;
      duplicateOverride?: { confirmed: boolean; reason: string } | null;
    },
    settings: CustomerSettingDto
  ): Promise<{ overridden: boolean; checkResult: DuplicateCheckResult }> {
    await this.acquireIdentifierLocks(tx, {
      companyId: params.companyId,
      excludeCustomerId: params.excludeCustomerId,
      phone: params.phone,
      email: params.email,
      taxNumber: params.taxNumber,
      commercialRegistrationNumber: params.commercialRegistrationNumber,
    });

    const checkResult = await this.checkDuplicates(
      {
        companyId: params.companyId,
        excludeCustomerId: params.excludeCustomerId,
        phone: params.phone,
        email: params.email,
        taxNumber: params.taxNumber,
        commercialRegistrationNumber: params.commercialRegistrationNumber,
      },
      settings,
      tx
    );

    if (!checkResult.hasMatches) {
      return { overridden: false, checkResult };
    }

    if (checkResult.blockingFields.length > 0) {
      await customerAuditService.recordInTx(tx, {
        companyId: params.companyId,
        customerId: params.excludeCustomerId ?? null,
        entityType: 'Customer',
        entityId: params.excludeCustomerId ? String(params.excludeCustomerId) : 'NEW',
        action: 'DUPLICATE_BLOCKED',
        actorEmployeeId: params.actorEmployeeId ?? null,
        newValues: {
          blockingFields: checkResult.blockingFields,
          matchedCustomerIds: checkResult.matches.map((m) => m.customerId),
        },
        domainEvent: {
          eventType: 'customer.duplicate_detected',
          aggregateType: 'Customer',
          aggregateId: params.excludeCustomerId ? String(params.excludeCustomerId) : 'NEW',
          payload: {
            companyId: String(params.companyId),
            customerId: params.excludeCustomerId ? String(params.excludeCustomerId) : null,
            matchedCustomerIds: checkResult.matches.map((m) => m.customerId),
            matchedFields: checkResult.blockingFields,
            overridden: false,
            actorEmployeeId: params.actorEmployeeId ? String(params.actorEmployeeId) : null,
          },
        },
      });

      throw new CustomerDuplicateError(
        `Duplicate customer blocked for field(s): ${checkResult.blockingFields.join(', ')}.`,
        'DUPLICATE_BLOCKED',
        checkResult
      );
    }

    // Warning-only matches
    const overrideRequested = params.duplicateOverride?.confirmed === true;
    if (!overrideRequested) {
      throw new CustomerDuplicateError(
        `Potential duplicate customer found for field(s): ${checkResult.warningFields.join(', ')}.`,
        'DUPLICATE_WARNING',
        checkResult
      );
    }

    if (!settings.allowDuplicateOverride) {
      throw new CustomerDuplicateError(
        'Duplicate override is disabled in customer settings.',
        'DUPLICATE_BLOCKED',
        checkResult
      );
    }

    await customerAuthService.assertAuthorized({
      companyId: params.companyId,
      employeeId: params.actorEmployeeId,
      requiredPermission: 'customers.duplicates.override',
    });

    await customerAuditService.recordInTx(tx, {
      companyId: params.companyId,
      customerId: params.excludeCustomerId ?? null,
      entityType: 'Customer',
      entityId: params.excludeCustomerId ? String(params.excludeCustomerId) : 'NEW',
      action: 'DUPLICATE_OVERRIDDEN',
      actorEmployeeId: params.actorEmployeeId ?? null,
      newValues: {
        warningFields: checkResult.warningFields,
        matchedCustomerIds: checkResult.matches.map((m) => m.customerId),
      },
      reason: params.duplicateOverride!.reason,
      recordSecurityAudit: true,
      domainEvent: {
        eventType: 'customer.duplicate_detected',
        aggregateType: 'Customer',
        aggregateId: params.excludeCustomerId ? String(params.excludeCustomerId) : 'NEW',
        payload: {
          companyId: String(params.companyId),
          customerId: params.excludeCustomerId ? String(params.excludeCustomerId) : null,
          matchedCustomerIds: checkResult.matches.map((m) => m.customerId),
          matchedFields: checkResult.warningFields,
          overridden: true,
          actorEmployeeId: params.actorEmployeeId ? String(params.actorEmployeeId) : null,
          reason: params.duplicateOverride!.reason,
        },
      },
    });

    return { overridden: true, checkResult };
  }
}

export const customerDuplicateService = new CustomerDuplicateService();
