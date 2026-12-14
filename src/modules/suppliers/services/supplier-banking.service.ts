/**
 * Supplier Banking Service
 * Feature: 009-supplier-management (US3: T032)
 * Enforces AES-256-GCM encryption at rest, masked returns, unmasking audit, and secondary verification.
 * @module modules/suppliers/services/supplier-banking.service
 */

import { prisma } from '@/lib/db/prisma';
import {
  encryptBankingData,
  decryptBankingData,
  maskAccountNumber,
  maskIban,
} from '../utils/banking-crypto';
import { parseBigIntId } from '../utils/supplier-auth.server';
import { SupplierAuditService } from './supplier-audit.service';
import {
  CreateSupplierBankAccountSchema,
  VerifySupplierBankAccountSchema,
  type CreateSupplierBankAccountInput,
  type VerifySupplierBankAccountInput,
} from '../schemas/supplier-bank.schema';
import type {
  SupplierBankAccountDTO,
  SupplierBankAccountUnmaskedDTO,
  BankVerificationStatus,
} from '../types/supplier.types';

export class SupplierBankingService {
  private auditService: SupplierAuditService;

  constructor() {
    this.auditService = new SupplierAuditService();
  }

  /**
   * Add a new encrypted supplier bank account
   */
  async createBankAccount(
    input: CreateSupplierBankAccountInput,
    context: { companyId: bigint; employeeId: bigint; userId?: string }
  ): Promise<SupplierBankAccountDTO> {
    const validated = CreateSupplierBankAccountSchema.parse(input);
    const supplierId = parseBigIntId(validated.supplierId, 'supplierId');
    const currencyId = validated.currencyId
      ? Number(parseBigIntId(validated.currencyId, 'currencyId'))
      : null;

    // Verify supplier exists and belongs to company
    const supplier = await prisma.supplier.findFirstOrThrow({
      where: { id: supplierId, companyId: context.companyId },
    });

    const encryptedAccount = encryptBankingData(validated.accountNumber);
    const maskedAccount = maskAccountNumber(validated.accountNumber);

    const encryptedIban = validated.iban ? encryptBankingData(validated.iban) : null;
    const maskedIban = validated.iban ? maskIban(validated.iban) : null;

    const account = await prisma.$transaction(async (tx) => {
      if (validated.isPrimary) {
        await tx.supplierBankAccount.updateMany({
          where: { supplierId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      return tx.supplierBankAccount.create({
        data: {
          supplierId,
          bankName: validated.bankName,
          accountHolder: validated.accountHolder,
          accountNumberEncrypted: encryptedAccount,
          accountNumberMasked: maskedAccount,
          ibanEncrypted: encryptedIban,
          ibanMasked: maskedIban,
          swiftBic: validated.swiftBic || null,
          branchCode: validated.branchCode || null,
          currencyId,
          isPrimary: validated.isPrimary,
          verificationStatus: 'PENDING',
        },
        include: {
          currency: true,
          verifiedByEmployee: true,
        },
      });
    });

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'BANK_ACCOUNT_CREATED',
      actorEmployeeId: context.employeeId,
      details: `Added bank account ${account.bankName} (${maskedAccount}) for supplier ${supplier.code}`,
    });

    return this.mapToDTO(account);
  }

  /**
   * List all bank accounts for a supplier with masked coordinates
   */
  async listBankAccounts(supplierId: bigint, companyId: bigint): Promise<SupplierBankAccountDTO[]> {
    const accounts = await prisma.supplierBankAccount.findMany({
      where: {
        supplierId,
        supplier: { companyId },
      },
      include: {
        currency: true,
        verifiedByEmployee: true,
      },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
    });

    return accounts.map(this.mapToDTO);
  }

  /**
   * Unmask bank coordinates (requires suppliers.bank.view permission and writes security audit log)
   */
  async unmaskBankAccount(
    bankAccountId: bigint,
    context: { companyId: bigint; employeeId: bigint; permissions: string[] }
  ): Promise<SupplierBankAccountUnmaskedDTO> {
    const hasPermission =
      context.permissions.includes('suppliers.bank.view') ||
      context.permissions.includes('admin') ||
      context.permissions.includes('*');

    if (!hasPermission) {
      throw new Error('Forbidden: Insufficient permissions to view sensitive bank coordinates');
    }

    const account = await prisma.supplierBankAccount.findFirstOrThrow({
      where: {
        id: bankAccountId,
        supplier: { companyId: context.companyId },
      },
      include: {
        currency: true,
        verifiedByEmployee: true,
      },
    });

    const decryptedAccount = decryptBankingData(account.accountNumberEncrypted);
    const decryptedIban = account.ibanEncrypted
      ? decryptBankingData(account.ibanEncrypted)
      : null;

    await this.auditService.logSecurityEvent({
      supplierId: account.supplierId,
      action: 'BANK_DETAILS_UNMASKED',
      actorEmployeeId: context.employeeId,
      details: `Decrypted and viewed coordinates for bank account ${account.bankName} (ID: ${account.id})`,
    });

    return {
      ...this.mapToDTO(account),
      accountNumber: decryptedAccount,
      iban: decryptedIban,
    };
  }

  /**
   * Perform secondary verification on a supplier bank account
   */
  async verifyBankAccount(
    input: VerifySupplierBankAccountInput,
    context: { companyId: bigint; employeeId: bigint; permissions: string[] }
  ): Promise<SupplierBankAccountDTO> {
    const hasPermission =
      context.permissions.includes('suppliers.bank.manage') ||
      context.permissions.includes('admin') ||
      context.permissions.includes('*');

    if (!hasPermission) {
      throw new Error('Forbidden: Insufficient permissions to verify bank accounts');
    }

    const validated = VerifySupplierBankAccountSchema.parse(input);
    const bankAccountId = parseBigIntId(validated.bankAccountId, 'bankAccountId');

    const existing = await prisma.supplierBankAccount.findFirstOrThrow({
      where: {
        id: bankAccountId,
        supplier: { companyId: context.companyId },
      },
    });

    const updated = await prisma.supplierBankAccount.update({
      where: { id: bankAccountId },
      data: {
        verificationStatus: validated.decision,
        verifiedByEmployeeId: context.employeeId,
        verifiedAt: new Date(),
      },
      include: {
        currency: true,
        verifiedByEmployee: true,
      },
    });

    await this.auditService.logSecurityEvent({
      supplierId: existing.supplierId,
      action: validated.decision === 'VERIFIED' ? 'BANK_ACCOUNT_VERIFIED' : 'BANK_ACCOUNT_REJECTED',
      actorEmployeeId: context.employeeId,
      details: `Secondary verification decision '${validated.decision}' applied to account ${existing.bankName} (${existing.accountNumberMasked})${
        validated.rejectionReason ? `. Reason: ${validated.rejectionReason}` : ''
      }`,
    });

    return this.mapToDTO(updated);
  }

  /**
   * Delete a bank account
   */
  async deleteBankAccount(
    bankAccountId: bigint,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<void> {
    const account = await prisma.supplierBankAccount.findFirstOrThrow({
      where: {
        id: bankAccountId,
        supplier: { companyId: context.companyId },
      },
    });

    await prisma.supplierBankAccount.delete({
      where: { id: bankAccountId },
    });

    await this.auditService.logSecurityEvent({
      supplierId: account.supplierId,
      action: 'BANK_ACCOUNT_DELETED',
      actorEmployeeId: context.employeeId,
      details: `Deleted bank account ${account.bankName} (${account.accountNumberMasked})`,
    });
  }

  private mapToDTO(account: any): SupplierBankAccountDTO {
    return {
      id: account.id.toString(),
      supplierId: account.supplierId.toString(),
      bankName: account.bankName,
      accountHolder: account.accountHolder,
      accountNumberMasked: account.accountNumberMasked,
      ibanMasked: account.ibanMasked,
      swiftBic: account.swiftBic,
      branchCode: account.branchCode,
      currencyId: account.currencyId ? account.currencyId.toString() : null,
      currencyCode: account.currency?.code || null,
      isPrimary: account.isPrimary,
      verificationStatus: account.verificationStatus as BankVerificationStatus,
      verifiedByEmployeeName: account.verifiedByEmployee
        ? `${account.verifiedByEmployee.firstName} ${account.verifiedByEmployee.lastName}`
        : null,
      verifiedAt: account.verifiedAt ? account.verifiedAt.toISOString() : null,
      createdAt: account.createdAt.toISOString(),
    };
  }
}

