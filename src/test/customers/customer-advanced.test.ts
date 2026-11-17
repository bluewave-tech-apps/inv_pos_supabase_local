/**
 * User Story 7 Tests: Timeline, Notes/Docs, Non-Cyclic Merge, CSV Import/Export, Channels & Reports
 * Feature: 018-customer-management (T055)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { customerService } from '@/modules/customers/services/customer.service';
import { customerNotesDocsService } from '@/modules/customers/services/customer-notes-docs.service';
import { customerHistoryService } from '@/modules/customers/services/customer-history.service';
import { customerMergeService } from '@/modules/customers/services/customer-merge.service';
import { customerImportExportService } from '@/modules/customers/services/customer-import-export.service';
import { customerReportsService } from '@/modules/customers/services/customer-reports.service';
import { customerSettingsService } from '@/modules/customers/services/customer-settings.service';

describe('US7: Timeline, Notes/Docs, Merge, Import/Export, External Refs & Reports', () => {
  const suffix = Date.now().toString().slice(-6);
  let companyId: bigint;
  let branchId: bigint;
  let employeeId: bigint;
  let currencyId: number;
  const createdCustomerIds: bigint[] = [];
  const createdOrderIds: bigint[] = [];

  beforeAll(async () => {
    const company =
      (await prisma.company.findFirst({
        where: { code: 'COMPANY-ENTERPRISE', isActive: true },
      })) ??
      (await prisma.company.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      }));
    companyId = company.id;
    currencyId = company.defaultCurrencyId;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
    });
    branchId = branch.id;

    const emp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    });
    employeeId = emp.id;
  });

  afterAll(async () => {
    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`);
        if (createdOrderIds.length > 0) {
          await tx.salesOrder.deleteMany({ where: { id: { in: createdOrderIds } } });
        }
        if (createdCustomerIds.length > 0) {
          await tx.customerNote.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerDocument.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerExternalReference.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerIndividualDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerBusinessDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerMergeHistory.deleteMany({
            where: {
              OR: [
                { sourceCustomerId: { in: createdCustomerIds } },
                { masterCustomerId: { in: createdCustomerIds } },
              ],
            },
          });
          await tx.customerAuditLog.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
        }
      })
      .catch(() => {});
  });

  it('adds notes & document metadata, builds cross-module Customer Timeline, and returns summary report', async () => {
    const cust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'BUSINESS',
        displayName: `Timeline Corp ${suffix}`,
        source: 'MANUAL',
        businessDetails: { legalName: `Timeline Corp LLC ${suffix}` },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(cust.id));

    const note = await customerNotesDocsService.addNote(
      companyId,
      cust.id,
      { title: 'KYC Note', content: 'Verified commercial registry', isPinned: true },
      employeeId
    );
    expect(note.isPinned).toBe(true);

    const doc = await customerNotesDocsService.attachDocument(
      companyId,
      cust.id,
      {
        documentType: 'TAX_CERTIFICATE',
        documentNumber: `TAX-DOC-${suffix}`,
        fileKey: `${companyId}/${cust.id}/sample-${suffix}.pdf`,
        fileName: 'tax-cert.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 2048,
      },
      employeeId
    );
    expect(doc.storageBucket).toBe('customer-documents');

    const order = await prisma.salesOrder.create({
      data: {
        companyId,
        branchId,
        customerId: BigInt(cust.id),
        orderNumber: `SO-TL-${suffix}`,
        orderDate: new Date(),
        currencyId,
        subtotal: 500,
        grandTotal: 500,
        createdByEmployeeId: employeeId,
      },
    });
    createdOrderIds.push(order.id);

    const timeline = await customerHistoryService.getCustomerTimeline(companyId, cust.id);
    expect(timeline.some((e) => e.category === 'NOTE' && e.title === 'KYC Note')).toBe(true);
    expect(timeline.some((e) => e.category === 'ORDER' && e.referenceNumber === `SO-TL-${suffix}`)).toBe(true);

    const report = await customerReportsService.getSummaryReport(companyId);
    expect(report.totalCustomers).toBeGreaterThan(0);
    expect(report.businessCount).toBeGreaterThan(0);
  });

  it('performs transactional non-cyclic Customer Merge preserving orders and blocking Walk-in or duplicate merges', async () => {
    const src = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `Merge Source ${suffix}`,
        source: 'MANUAL',
        individualDetails: { firstName: 'Merge', lastName: `Source ${suffix}` },
      },
      employeeId
    );
    const master = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `Merge Master ${suffix}`,
        source: 'MANUAL',
        individualDetails: { firstName: 'Merge', lastName: `Master ${suffix}` },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(src.id), BigInt(master.id));

    const order = await prisma.salesOrder.create({
      data: {
        companyId,
        branchId,
        customerId: BigInt(src.id),
        orderNumber: `SO-MRG-${suffix}`,
        orderDate: new Date(),
        currencyId,
        subtotal: 250,
        grandTotal: 250,
        createdByEmployeeId: employeeId,
      },
    });
    createdOrderIds.push(order.id);

    await customerNotesDocsService.addNote(
      companyId,
      src.id,
      { title: 'Source Note', content: 'Carry over to master', isPinned: false },
      employeeId
    );

    const mergeRes = await customerMergeService.mergeCustomers(
      companyId,
      {
        sourceCustomerId: src.id,
        masterCustomerId: master.id,
        reason: 'Duplicate registration consolidation',
      },
      employeeId
    );
    expect(mergeRes.relinkedCounts.salesOrders).toBe(1);
    expect(mergeRes.relinkedCounts.customerNotes).toBe(1);

    const refreshedSource = await customerService.getCustomerById(companyId, src.id);
    expect(refreshedSource.status).toBe('MERGED');
    expect(refreshedSource.isActive).toBe(false);
    expect(refreshedSource.mergedIntoCustomerId).toBe(master.id);

    const relinkedOrder = await prisma.salesOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(relinkedOrder.customerId).toBe(BigInt(master.id));

    // Re-merging already merged source is rejected
    await expect(
      customerMergeService.mergeCustomers(
        companyId,
        {
          sourceCustomerId: src.id,
          masterCustomerId: master.id,
          reason: 'Retry merge',
        },
        employeeId
      )
    ).rejects.toThrow(/already MERGED/i);

    // Merging Walk-in Customer is rejected
    const settings = await customerSettingsService.getSettings(companyId);
    await expect(
      customerMergeService.mergeCustomers(
        companyId,
        {
          sourceCustomerId: settings.walkinCustomerId!,
          masterCustomerId: master.id,
          reason: 'Walkin merge try',
        },
        employeeId
      )
    ).rejects.toThrow(/Walk-in Customer/i);
  });

  it('imports CSV rows with validation and exports formula-safe CSV', async () => {
    const csvInput = [
      'customer_type,display_name,first_name,last_name,phone,email,tax_number',
      `INDIVIDUAL,=CMD() Malicious ${suffix},Evil,Formula,+20199${suffix}1,csv1.${suffix}@test.com,`,
      `BUSINESS,CSV Biz ${suffix},,,,csv2.${suffix}@test.com,TAX-CSV-${suffix}`,
    ].join('\n');

    const importRes = await customerImportExportService.importCustomersCsv(
      companyId,
      { csvContent: csvInput, skipDuplicates: false },
      employeeId
    );
    expect(importRes.createdCount).toBe(2);
    expect(importRes.errorCount).toBe(0);

    const exported = await customerImportExportService.exportCustomersCsv(companyId, {
      search: suffix,
    });
    expect(exported.count).toBeGreaterThanOrEqual(2);
    // Formula-injection prefix must be escaped with leading apostrophe inside CSV quotes
    expect(exported.csv).toContain(`"'=CMD() Malicious ${suffix}"`);

    const importedCustomers = await prisma.customer.findMany({
      where: {
        companyId,
        normalizedEmail: { in: [`csv1.${suffix}@test.com`, `csv2.${suffix}@test.com`] },
      },
      select: { id: true },
    });
    for (const ic of importedCustomers) {
      createdCustomerIds.push(ic.id);
    }
  });
});
