/**
 * Document Print Logging Service with Automatic ORIGINAL vs REPRINT Watermark Detection
 * Feature: 010-transactions-management (US9: T064)
 */

import { prisma } from '@/lib/db/prisma';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';

export interface RecordPrintEventInput {
  companyId: string;
  documentType: string;
  documentId: string;
  templateId?: string | null;
  printerName?: string | null;
  printStatus?: 'SUCCESS' | 'FAILED';
  printedByEmployeeId?: string;
}

export class DocumentPrintLogService {
  /**
   * Determine if a document has already been printed successfully
   */
  async getSuccessfulPrintCount(params: {
    companyId: string;
    documentType: string;
    documentId: string;
  }): Promise<number> {
    return await prisma.documentPrintLog.count({
      where: {
        companyId: BigInt(params.companyId),
        documentType: params.documentType.toUpperCase(),
        documentId: BigInt(params.documentId),
        printStatus: 'SUCCESS',
      },
    });
  }

  /**
   * Record a print event.
   * First successful print is automatically classified as ORIGINAL (copyCount = 1).
   * Subsequent prints are automatically classified as REPRINT (copyCount = N) with watermark requirement.
   */
  async logPrintEvent(input: RecordPrintEventInput) {
    const companyId = BigInt(input.companyId);
    const docType = input.documentType.toUpperCase();
    const docId = BigInt(input.documentId);

    let empId: bigint;
    if (input.printedByEmployeeId) {
      empId = BigInt(input.printedByEmployeeId);
    } else {
      const emp = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
      empId = emp.id;
    }

    const priorCount = await this.getSuccessfulPrintCount({
      companyId: input.companyId,
      documentType: docType,
      documentId: input.documentId,
    });

    const isReprint = priorCount > 0;
    const printType = isReprint ? 'REPRINT' : 'ORIGINAL';
    const copyCount = priorCount + 1;

    const created = await prisma.documentPrintLog.create({
      data: {
        companyId,
        documentType: docType,
        documentId: docId,
        templateId: input.templateId ? BigInt(input.templateId) : null,
        printType,
        copyCount,
        printerName: input.printerName || 'System Default Printer',
        printedByEmployeeId: empId,
        printStatus: input.printStatus || 'SUCCESS',
      },
    });

    if (isReprint) {
      await transactionAuditService.logEvent({
        actorEmployeeId: empId,
        eventType: 'DOCUMENT_REPRINTED',
        targetEntityType: docType,
        targetEntityId: input.documentId,
        newValues: {
          printLogId: created.id.toString(),
          printType,
          copyCount,
          watermarkApplied: 'COPY / REPRINT',
        },
      });
    }

    return {
      id: created.id.toString(),
      companyId: created.companyId.toString(),
      documentType: created.documentType,
      documentId: created.documentId.toString(),
      printType: created.printType,
      copyCount: created.copyCount,
      isReprint,
      watermarkText: isReprint ? 'COPY / REPRINT' : null,
      printerName: created.printerName,
      printStatus: created.printStatus,
      printedAt: created.printedAt.toISOString(),
    };
  }

  /**
   * List print logs for a document
   */
  async listPrintLogs(params: {
    companyId: string;
    documentType?: string;
    documentId?: string;
    limit?: number;
  }) {
    const logs = await prisma.documentPrintLog.findMany({
      where: {
        companyId: BigInt(params.companyId),
        ...(params.documentType ? { documentType: params.documentType.toUpperCase() } : {}),
        ...(params.documentId ? { documentId: BigInt(params.documentId) } : {}),
      },
      include: {
        template: true,
        printedByEmployee: true,
      },
      orderBy: { printedAt: 'desc' },
      take: params.limit || 50,
    });

    return logs.map((l) => ({
      id: l.id.toString(),
      documentType: l.documentType,
      documentId: l.documentId.toString(),
      templateName: l.template?.templateName || 'Standard Layout',
      printType: l.printType,
      copyCount: l.copyCount,
      printerName: l.printerName,
      printedByEmployeeId: l.printedByEmployeeId.toString(),
      printStatus: l.printStatus,
      printedAt: l.printedAt.toISOString(),
    }));
  }
}

export const documentPrintLogService = new DocumentPrintLogService();

