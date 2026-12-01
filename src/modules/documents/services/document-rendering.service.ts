/**
 * Multi-Format Document Rendering Service (Thermal 80mm/58mm & A4/A5)
 * Feature: 010-transactions-management (US9: T063)
 */

import { prisma } from '@/lib/db/prisma';
import {
  UpsertInvoiceTemplateSchema,
  type UpsertInvoiceTemplateInput,
} from '../schemas/document.schema';
import { documentPrintLogService } from './document-print-log.service';
import { formatDecimal4 } from '@/modules/transactions/utils/currency-math';
import { sanitizeString } from '@/lib/security/sanitize';

export class DocumentRenderingService {
  /**
   * Create or update an Invoice/Receipt Print Template
   */
  async upsertTemplate(input: UpsertInvoiceTemplateInput & { companyId: string }) {
    const validated = UpsertInvoiceTemplateSchema.parse(input);
    const companyId = BigInt(input.companyId);

    return await prisma.$transaction(async (tx) => {
      if (validated.isDefault) {
        await tx.invoiceTemplate.updateMany({
          where: {
            companyId,
            documentType: validated.documentType.toUpperCase(),
            isDefault: true,
          },
          data: { isDefault: false },
        });
      }

      if (validated.id) {
        const updated = await tx.invoiceTemplate.update({
          where: { id: BigInt(validated.id) },
          data: {
            templateName: validated.templateName,
            documentType: validated.documentType.toUpperCase(),
            layoutFormat: validated.layoutFormat,
            logoUrl: validated.logoUrl ?? null,
            headerText: validated.headerText ?? null,
            footerText: validated.footerText ?? null,
            returnPolicyText: validated.returnPolicyText ?? null,
            showTaxBreakdown: validated.showTaxBreakdown,
            showQrCode: validated.showQrCode,
            isDefault: validated.isDefault,
          },
        });
        return this.mapTemplateDTO(updated);
      }

      const created = await tx.invoiceTemplate.create({
        data: {
          companyId,
          templateName: validated.templateName,
          documentType: validated.documentType.toUpperCase(),
          layoutFormat: validated.layoutFormat,
          logoUrl: validated.logoUrl ?? null,
          headerText: validated.headerText ?? null,
          footerText: validated.footerText ?? null,
          returnPolicyText: validated.returnPolicyText ?? null,
          showTaxBreakdown: validated.showTaxBreakdown,
          showQrCode: validated.showQrCode,
          isDefault: validated.isDefault,
        },
      });
      return this.mapTemplateDTO(created);
    });
  }

  /**
   * List Invoice/Receipt Templates for a company
   */
  async listTemplates(companyId: string, documentType?: string) {
    const rows = await prisma.invoiceTemplate.findMany({
      where: {
        companyId: BigInt(companyId),
        ...(documentType ? { documentType: documentType.toUpperCase() } : {}),
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((r) => this.mapTemplateDTO(r));
  }

  /**
   * Render a document into printable HTML & metadata for A4, A5, THERMAL_80MM, or THERMAL_58MM
   * Automatically checks print history and injects "COPY / REPRINT" watermark on reprints.
   */
  async renderAndPrintDocument(params: {
    companyId: string;
    documentType: string;
    documentId: string;
    templateId?: string;
    format?: 'A4' | 'A5' | 'THERMAL_80MM' | 'THERMAL_58MM';
    printerName?: string;
    printedByEmployeeId?: string;
    recordPrintLog?: boolean;
  }) {
    const companyId = BigInt(params.companyId);
    const docType = params.documentType.toUpperCase();
    const docId = BigInt(params.documentId);

    // Resolve template
    let template = null;
    if (params.templateId) {
      template = await prisma.invoiceTemplate.findUnique({
        where: { id: BigInt(params.templateId) },
      });
    } else {
      template = await prisma.invoiceTemplate.findFirst({
        where: {
          companyId,
          documentType: docType,
          isDefault: true,
        },
      });
    }

    const layoutFormat = params.format || template?.layoutFormat || 'THERMAL_80MM';

    // Load document data (SalesInvoice or SalesReturn)
    let documentNumber = `${docType}-${params.documentId}`;
    let grandTotal = '0.0000';
    let taxAmount = '0.0000';
    let lineItems: Array<{ description: string; qty: string; price: string; total: string }> = [];

    if (docType === 'SALES_INVOICE' || docType === 'POS_INVOICE') {
      const inv = await prisma.salesInvoice.findUnique({
        where: { id: docId },
        include: {
          lines: {
            include: { inventoryItem: true },
          },
        },
      });
      if (inv) {
        documentNumber = inv.invoiceNumber;
        grandTotal = formatDecimal4(inv.grandTotal.toString());
        taxAmount = formatDecimal4(inv.taxAmount.toString());
        lineItems = inv.lines.map((l) => ({
          description: l.inventoryItem.inventoryCode,
          qty: formatDecimal4(l.quantity.toString()),
          price: formatDecimal4(l.unitPrice.toString()),
          total: formatDecimal4(l.lineTotal.toString()),
        }));
      }
    } else if (docType === 'SALES_RETURN') {
      const sr = await prisma.salesReturn.findUnique({
        where: { id: docId },
        include: {
          lines: {
            include: { inventoryItem: true },
          },
        },
      });
      if (sr) {
        documentNumber = sr.returnNumber;
        grandTotal = formatDecimal4(sr.totalRefundAmount.toString());
        lineItems = sr.lines.map((l) => ({
          description: l.inventoryItem.inventoryCode,
          qty: formatDecimal4(l.returnQuantity.toString()),
          price: formatDecimal4(l.unitPrice.toString()),
          total: formatDecimal4(l.refundAmount.toString()),
        }));
      }
    }

    // Record print log (or inspect existing print count)
    let printLog = null;
    if (params.recordPrintLog !== false) {
      printLog = await documentPrintLogService.logPrintEvent({
        companyId: params.companyId,
        documentType: docType,
        documentId: params.documentId,
        templateId: template?.id.toString() || null,
        printerName: params.printerName,
        printedByEmployeeId: params.printedByEmployeeId,
      });
    } else {
      const priorCount = await documentPrintLogService.getSuccessfulPrintCount({
        companyId: params.companyId,
        documentType: docType,
        documentId: params.documentId,
      });
      printLog = {
        id: 'PREVIEW',
        printType: priorCount > 0 ? ('REPRINT' as const) : ('ORIGINAL' as const),
        copyCount: priorCount + 1,
        isReprint: priorCount > 0,
        watermarkText: priorCount > 0 ? 'COPY / REPRINT' : null,
      };
    }

    const cssWidthMap: Record<string, string> = {
      THERMAL_80MM: '80mm',
      THERMAL_58MM: '58mm',
      A4: '210mm',
      A5: '148mm',
    };
    const normalizedFormat = Object.prototype.hasOwnProperty.call(
      cssWidthMap,
      layoutFormat
    )
      ? layoutFormat
      : 'THERMAL_80MM';
    const pageWidth = cssWidthMap[normalizedFormat] || '80mm';
    const copyCountNum = Number(printLog.copyCount) || 1;
    const watermarkBanner = printLog.isReprint
      ? `<div class="watermark-banner" data-watermark="COPY / REPRINT">*** COPY / REPRINT (Copy #${copyCountNum}) ***</div>`
      : '';

    const html = `
      <div class="print-document format-${normalizedFormat.toLowerCase()}" style="width: ${pageWidth};">
        ${watermarkBanner}
        <header>
          <h2>${sanitizeString(template?.headerText || 'ENTERPRISE COMMERCIAL DOCUMENT')}</h2>
          <p>Document: <strong>${sanitizeString(documentNumber)}</strong></p>
        </header>
        <table>
          <thead>
            <tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr>
          </thead>
          <tbody>
            ${lineItems
              .map(
                (i) =>
                  `<tr><td>${sanitizeString(i.description)}</td><td>${sanitizeString(i.qty)}</td><td>${sanitizeString(i.price)}</td><td>${sanitizeString(i.total)}</td></tr>`
              )
              .join('')}
          </tbody>
        </table>
        <footer>
          ${template?.showTaxBreakdown !== false ? `<p>Tax: ${sanitizeString(taxAmount)}</p>` : ''}
          <p><strong>Grand Total: ${sanitizeString(grandTotal)}</strong></p>
          ${template?.returnPolicyText ? `<p class="policy">${sanitizeString(template.returnPolicyText)}</p>` : ''}
          ${template?.footerText ? `<p>${sanitizeString(template.footerText)}</p>` : ''}
        </footer>
      </div>
    `.trim();

    return {
      documentType: docType,
      documentId: params.documentId,
      documentNumber,
      layoutFormat,
      pageWidth,
      isReprint: printLog.isReprint,
      printType: printLog.printType,
      copyCount: printLog.copyCount,
      watermarkText: printLog.watermarkText,
      html,
      printLogId: printLog.id,
    };
  }

  private mapTemplateDTO(t: any) {
    return {
      id: t.id.toString(),
      companyId: t.companyId.toString(),
      templateName: t.templateName,
      documentType: t.documentType,
      layoutFormat: t.layoutFormat,
      logoUrl: t.logoUrl,
      headerText: t.headerText,
      footerText: t.footerText,
      returnPolicyText: t.returnPolicyText,
      showTaxBreakdown: t.showTaxBreakdown,
      showQrCode: t.showQrCode,
      isDefault: t.isDefault,
    };
  }
}

export const documentRenderingService = new DocumentRenderingService();

