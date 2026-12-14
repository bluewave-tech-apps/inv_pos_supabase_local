/**
 * Supplier Banking & Financials Server Functions & API
 * Feature: 009-supplier-management (US3: T034)
 * @module modules/suppliers/api/supplier-banking.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  parseBigIntId,
  requireAuthorizedSupplierContext,
} from '../utils/supplier-auth.server';
import { SupplierBankingService } from '../services/supplier-banking.service';
import { SupplierCreditService } from '../services/supplier-credit.service';
import { sanitizeBankingCryptoError } from '../utils/banking-crypto';
import {
  CreateSupplierBankAccountSchema,
  VerifySupplierBankAccountSchema,
} from '../schemas/supplier-bank.schema';
import { UpdateSupplierFinancialsSchema } from '../schemas/supplier-financials.schema';

const getBankingService = () => new SupplierBankingService();
const getCreditService = () => new SupplierCreditService();

/**
 * Update supplier financial terms and credit limits
 */
export const updateSupplierFinancialsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSupplierFinancialsSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.financial.manage', {
      isMutation: true,
    });
    await getCreditService().updateFinancialTerms(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
    return { success: true, supplierId: data.supplierId };
  });

/**
 * Get supplier credit exposure and utilization metrics
 */
export const getSupplierCreditExposureServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.bank.view',
      'suppliers.supplier.view',
    ]);
    return await getCreditService().getCreditExposure(
      parseBigIntId(supplierId, 'supplierId'),
      ctx.companyId
    );
  });

/**
 * List bank accounts for a supplier (masked)
 */
export const listSupplierBankAccountsServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.bank.view',
      'suppliers.bank.manage',
    ]);
    return await getBankingService().listBankAccounts(
      parseBigIntId(supplierId, 'supplierId'),
      ctx.companyId
    );
  });

/**
 * Add an encrypted bank account for a supplier
 */
export const createSupplierBankAccountServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierBankAccountSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.bank.manage', {
      isMutation: true,
    });
    try {
      return await getBankingService().createBankAccount(data, {
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        userId: ctx.authUserId,
      });
    } catch (error) {
      throw sanitizeBankingCryptoError(error, 'encrypt');
    }
  });

/**
 * Unmask sensitive bank account coordinates (requires RBAC authorization)
 */
export const unmaskSupplierBankAccountServerFn = createServerFn({ method: 'POST' })
  .validator((bankAccountId: unknown) => z.string().min(1).parse(bankAccountId))
  .handler(async ({ data: bankAccountId }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.bank.view', {
      isMutation: true,
    });
    try {
      return await getBankingService().unmaskBankAccount(
        parseBigIntId(bankAccountId, 'bankAccountId'),
        {
          companyId: ctx.companyId,
          employeeId: ctx.employeeId,
          permissions: ctx.grantedPermissions,
        }
      );
    } catch (error) {
      throw sanitizeBankingCryptoError(error, 'decrypt');
    }
  });

/**
 * Verify a supplier bank account (secondary verification)
 */
export const verifySupplierBankAccountServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => VerifySupplierBankAccountSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.bank.manage', {
      isMutation: true,
    });
    return await getBankingService().verifyBankAccount(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
      permissions: ctx.grantedPermissions,
    });
  });

/**
 * Delete a supplier bank account
 */
export const deleteSupplierBankAccountServerFn = createServerFn({ method: 'POST' })
  .validator((bankAccountId: unknown) => z.string().min(1).parse(bankAccountId))
  .handler(async ({ data: bankAccountId }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.bank.manage', {
      isMutation: true,
    });
    await getBankingService().deleteBankAccount(
      parseBigIntId(bankAccountId, 'bankAccountId'),
      {
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
      }
    );
    return { success: true };
  });
