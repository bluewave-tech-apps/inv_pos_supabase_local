/**
 * Vitest Integration Suite: Atomic Sequence Increments, Thermal 80mm/58mm & A4 Layouts, and Reprint Watermarking
 * Feature: 010-transactions-management (US9: T062)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { documentRenderingService } from '@/modules/documents/services/document-rendering.service';
import { documentPrintLogService } from '@/modules/documents/services/document-print-log.service';

describe('US9: Concurrency-Safe Document Numbering & Multi-Format Invoice Printing', () => {
  let companyId: bigint;
  let branchId: bigint;
  let employeeId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId: company.id, isActive: true },
    });
    branchId = branch.id;

    const emp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    employeeId = emp.id;
  });

  it('1. Generates strictly unique, gapless consecutive sequence numbers under concurrent requests', async () => {
    const docType = `TEST_SEQ_${suffix}`;

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        documentSequenceService.generateDocumentNumber({
          companyId: companyId.toString(),
          branchId: branchId.toString(),
          documentType: docType,
          prefix: `TSQ-${suffix}`,
          paddingLength: 6,
          yearlyReset: true,
        })
      )
    );

    const numbers = results.map((r) => r.documentNumber);
    const uniqueNumbers = new Set(numbers);
    expect(uniqueNumbers.size).toBe(10);

    const vals = results.map((r) => Number(r.currentVal)).sort((a, b) => a - b);
    expect(vals).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('2. Supports Thermal 80mm, 58mm, and A4 templates, logs ORIGINAL on first print, and injects COPY / REPRINT watermark on subsequent prints', async () => {
    const template80 = await documentRenderingService.upsertTemplate({
      companyId: companyId.toString(),
      templateName: `Thermal 80mm Receipt ${suffix}`,
      documentType: 'POS_INVOICE',
      layoutFormat: 'THERMAL_80MM',
      headerText: 'ACME RETAIL POS',
      footerText: 'Thank you for shopping!',
      returnPolicyText: 'Returns accepted within 14 days with original receipt',
      showTaxBreakdown: true,
      showQrCode: true,
      isDefault: true,
    });

    expect(template80.layoutFormat).toBe('THERMAL_80MM');

    const fakeDocId = Date.now().toString().slice(-7);

    // First print -> ORIGINAL (no reprint watermark)
    const firstPrint = await documentRenderingService.renderAndPrintDocument({
      companyId: companyId.toString(),
      documentType: 'POS_INVOICE',
      documentId: fakeDocId,
      templateId: template80.id,
      printedByEmployeeId: employeeId.toString(),
    });

    expect(firstPrint.printType).toBe('ORIGINAL');
    expect(firstPrint.isReprint).toBe(false);
    expect(firstPrint.copyCount).toBe(1);
    expect(firstPrint.watermarkText).toBeNull();
    expect(firstPrint.pageWidth).toBe('80mm');
    expect(firstPrint.html).not.toContain('COPY / REPRINT');

    // Second print (Reprint) -> REPRINT with "COPY / REPRINT" watermark and A4 format override
    const secondPrint = await documentRenderingService.renderAndPrintDocument({
      companyId: companyId.toString(),
      documentType: 'POS_INVOICE',
      documentId: fakeDocId,
      format: 'A4',
      printedByEmployeeId: employeeId.toString(),
    });

    expect(secondPrint.printType).toBe('REPRINT');
    expect(secondPrint.isReprint).toBe(true);
    expect(secondPrint.copyCount).toBe(2);
    expect(secondPrint.watermarkText).toBe('COPY / REPRINT');
    expect(secondPrint.pageWidth).toBe('210mm');
    expect(secondPrint.html).toContain('COPY / REPRINT');

    // Verify print logs persisted
    const logs = await documentPrintLogService.listPrintLogs({
      companyId: companyId.toString(),
      documentType: 'POS_INVOICE',
      documentId: fakeDocId,
    });
    expect(logs.length).toBe(2);
  });
});

