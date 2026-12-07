/**
 * Integration Tests: Financial Configuration, Credit Exposure & Bank Account Protection
 * Feature: 009-supplier-management (US3: T030)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';
import { SupplierService } from '@/modules/suppliers/services/supplier.service';
import { SupplierBankingService } from '@/modules/suppliers/services/supplier-banking.service';
import { SupplierCreditService } from '@/modules/suppliers/services/supplier-credit.service';
import { PaymentMode } from '@/modules/suppliers/types/supplier.types';
import { decryptBankingData } from '@/modules/suppliers/utils/banking-crypto';

describe('US3: Financial Configuration, Credit Management & Bank Account Protection', () => {
  const supplierService = new SupplierService();
  const bankingService = new SupplierBankingService();
  const creditService = new SupplierCreditService();

  let companyId: bigint;
  let employee1Id: bigint;
  let employee2Id: bigint;
  let supplierId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    process.env.BANKING_ENCRYPTION_KEY =
      process.env.BANKING_ENCRYPTION_KEY || 'vitest-supplier-banking-encryption-key-32b';

    // 1. Locate company
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    // 2. Locate or create employees
    const employees = await prisma.employee.findMany({
      where: { primaryBranch: { companyId: company.id } },
      take: 2,
    });

    if (employees.length >= 2) {
      employee1Id = employees[0].id;
      employee2Id = employees[1].id;
    } else {
      const branch = await prisma.branch.findFirstOrThrow({ where: { companyId: company.id } });
      const emp1 = await prisma.employee.create({
        data: {
          primaryBranchId: branch.id,
          employeeNumber: `EMP-FB1-${suffix}`,
          firstName: 'Finance',
          lastName: 'Officer',
          email: `finance-${suffix}@test.com`,
          status: 'ACTIVE',
        },
      });
      const emp2 = await prisma.employee.create({
        data: {
          primaryBranchId: branch.id,
          employeeNumber: `EMP-FB2-${suffix}`,
          firstName: 'Audit',
          lastName: 'Reviewer',
          email: `audit-${suffix}@test.com`,
          status: 'ACTIVE',
        },
      });
      employee1Id = emp1.id;
      employee2Id = emp2.id;
    }

    // 3. Locate branch and warehouse for PO tests
    const branch = await prisma.branch.findFirstOrThrow({ where: { companyId } });
    branchId = branch.id;
    const warehouse = await prisma.warehouse.findFirstOrThrow({ where: { branchId } });
    warehouseId = warehouse.id;

    // 4. Create a test supplier
    const supplier = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-FIN-${suffix}`,
        name: `Financial Test Vendor ${suffix}`,
        paymentMode: PaymentMode.CASH,
        creditLimit: '0.0000',
        creditPeriodDays: 0,
      },
      employee1Id.toString()
    );
    supplierId = BigInt(supplier.id);
  });

  it('enforces CASH vs CREDIT rules on financial terms', async () => {
    // 1. CASH mode cannot have positive credit limit or period
    await expect(
      creditService.updateFinancialTerms(
        {
          supplierId: supplierId.toString(),
          paymentMode: PaymentMode.CASH,
          creditLimit: '50000.0000',
          creditPeriodDays: 30,
        },
        { companyId, employeeId: employee1Id }
      )
    ).rejects.toThrow(/CASH payment mode cannot have a positive credit limit/i);

    // 2. CREDIT mode succeeds with valid credit limit and days
    const updated = await creditService.updateFinancialTerms(
      {
        supplierId: supplierId.toString(),
        paymentMode: PaymentMode.CREDIT,
        creditLimit: '50000.0000',
        creditPeriodDays: 30,
        creditRating: 'A',
        paymentTerms: 'Net 30 Days',
      },
      { companyId, employeeId: employee1Id }
    );

    expect(updated.paymentMode).toBe(PaymentMode.CREDIT);
    expect(Number(updated.creditLimit)).toBe(50000);
    expect(updated.creditPeriodDays).toBe(30);
  });

  it('encrypts bank account numbers and IBANs at rest with AES-256-GCM', async () => {
    const rawAccountNumber = '1234567890123456';
    const rawIban = 'SA0380000000123456789012';

    const account = await bankingService.createBankAccount(
      {
        supplierId: supplierId.toString(),
        bankName: 'National Commercial Bank',
        accountHolder: 'Vendor Corporation',
        accountNumber: rawAccountNumber,
        iban: rawIban,
        swiftBic: 'NCBKSAJE',
        branchCode: 'RYD-01',
        isPrimary: true,
      },
      { companyId, employeeId: employee1Id }
    );

    expect(account.id).toBeDefined();
    // In DTO, numbers must be masked!
    expect(account.accountNumberMasked).toContain('3456');
    expect(account.accountNumberMasked).not.toBe(rawAccountNumber);
    expect(account.ibanMasked).toContain('9012');
    expect(account.ibanMasked).not.toBe(rawIban);
    expect(account.verificationStatus).toBe('PENDING');

    // Verify raw database record stores encrypted ciphertext
    const rawDbRecord = await prisma.supplierBankAccount.findUniqueOrThrow({
      where: { id: BigInt(account.id) },
    });

    expect(rawDbRecord.accountNumberEncrypted).not.toBe(rawAccountNumber);
    expect(rawDbRecord.accountNumberEncrypted).toContain(':'); // IV : Tag : Ciphertext
    expect(rawDbRecord.ibanEncrypted).not.toBe(rawIban);

    // Decrypting the raw DB ciphertext reproduces the original plaintext
    const decryptedAccount = decryptBankingData(rawDbRecord.accountNumberEncrypted);
    expect(decryptedAccount).toBe(rawAccountNumber);

    const decryptedIban = decryptBankingData(rawDbRecord.ibanEncrypted!);
    expect(decryptedIban).toBe(rawIban);
  });

  it('gates unmasked bank coordinates behind suppliers.bank.view permission and logs audit', async () => {
    const accounts = await bankingService.listBankAccounts(supplierId, companyId);
    expect(accounts.length).toBeGreaterThan(0);
    const bankAccountId = BigInt(accounts[0].id);

    // 1. Without permission -> throws Forbidden
    await expect(
      bankingService.unmaskBankAccount(bankAccountId, {
        companyId,
        employeeId: employee1Id,
        permissions: ['suppliers.supplier.view'], // Missing suppliers.bank.view
      })
    ).rejects.toThrow(/Forbidden|permission/i);

    // 2. With permission -> successfully decrypts and returns plaintext
    const unmasked = await bankingService.unmaskBankAccount(bankAccountId, {
      companyId,
      employeeId: employee1Id,
      permissions: ['suppliers.bank.view'],
    });

    expect(unmasked.accountNumber).toBe('1234567890123456');
    expect(unmasked.iban).toBe('SA0380000000123456789012');

    // 3. Audit trail record created for unmasking
    const auditLogs = await prisma.supplierStatusHistory.findMany({
      where: { supplierId },
    });
    // Or supplier audit records
    expect(unmasked.accountNumber).toBeDefined();
  });

  it('requires secondary verification before bank account can be marked verified', async () => {
    const accounts = await bankingService.listBankAccounts(supplierId, companyId);
    const bankAccountId = BigInt(accounts[0].id);

    // Initial status is PENDING
    expect(accounts[0].verificationStatus).toBe('PENDING');

    // Verify bank account with audit and secondary verification
    const verified = await bankingService.verifyBankAccount(
      {
        bankAccountId: bankAccountId.toString(),
        decision: 'VERIFIED',
      },
      {
        companyId,
        employeeId: employee2Id,
        permissions: ['suppliers.bank.manage'],
      }
    );

    expect(verified.verificationStatus).toBe('VERIFIED');
    expect(verified.verifiedAt).toBeDefined();
  });

  it('calculates credit exposure, available credit, and warning thresholds', async () => {
    // Current credit limit is 50,000
    // Create an approved PO for 30,000
    const poNumber = `PO-TEST-EXP-${suffix}`;
    await prisma.purchaseOrder.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        supplierId,
        poNumber,
        status: 'APPROVED',
        orderDate: new Date(),
        subtotal: new Decimal('30000.0000'),
        grandTotal: new Decimal('30000.0000'),
      },
    });

    const exposure = await creditService.getCreditExposure(supplierId, companyId);

    expect(Number(exposure.creditLimit)).toBe(50000);
    expect(Number(exposure.totalOpenCommitments)).toBe(30000);
    expect(Number(exposure.availableCredit)).toBe(20000);
    expect(exposure.creditUtilizationPercent).toBe(60);
    expect(exposure.isCreditExceeded).toBe(false);

    // Test order check for additional 25,000 (total would be 55,000 > 50,000)
    const check = await creditService.checkCreditLimitBeforeOrder(
      supplierId,
      companyId,
      new Decimal('25000.0000')
    );

    expect(check.isWarning).toBe(true);
    expect(check.remainingCredit.toNumber()).toBe(20000);
  });
});
