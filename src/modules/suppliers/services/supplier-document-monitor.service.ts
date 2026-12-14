/**
 * Supplier Compliance Document Expiration Monitor Service
 * Feature: 009-supplier-management (US6: T064)
 * Runs idempotent sweeps creating 30/7/1-day advance alerts without duplicate replay.
 * @module modules/suppliers/services/supplier-document-monitor.service
 */

import { prisma } from '@/lib/db/prisma';
import { SupplierDocumentService } from './supplier-document.service';

export interface ExpirationSweepResult {
  alertsCreated: number;
  expiredDocumentsMarked: number;
  evaluatedDocumentsCount: number;
  timestamp: string;
}

export class SupplierDocumentMonitorService {
  /**
   * Run automated expiration sweep across all compliance documents
   */
  async runExpirationSweep(companyId: bigint): Promise<ExpirationSweepResult> {
    const documents = await prisma.supplierDocument.findMany({
      where: {
        expirationDate: { not: null },
        supplier: { companyId },
      },
      include: {
        supplier: true,
      },
    });

    const now = new Date();
    let alertsCreated = 0;
    let expiredDocumentsMarked = 0;
    const affectedSupplierIds = new Set<bigint>();

    for (const doc of documents) {
      if (!doc.expirationDate) continue;

      const exp = new Date(doc.expirationDate);
      const diffMs = exp.getTime() - now.getTime();
      const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      if (daysRemaining <= 0 && doc.verificationStatus !== 'EXPIRED') {
        await prisma.supplierDocument.update({
          where: { id: doc.id },
          data: { verificationStatus: 'EXPIRED' },
        });
        expiredDocumentsMarked++;
        affectedSupplierIds.add(doc.supplierId);
      }

      // Determine applicable alert types matching DocumentExpirationAlertDTO
      const applicableAlerts: Array<
        'EXPIRED' | 'EXPIRATION_1D' | 'EXPIRATION_7D' | 'EXPIRATION_30D'
      > = [];
      if (daysRemaining <= 0) {
        applicableAlerts.push('EXPIRED');
      }
      if (daysRemaining <= 1) {
        applicableAlerts.push('EXPIRATION_1D');
      }
      if (daysRemaining <= 7) {
        applicableAlerts.push('EXPIRATION_7D');
      }
      if (daysRemaining <= 30) {
        applicableAlerts.push('EXPIRATION_30D');
      }

      for (const alertType of applicableAlerts) {
        try {
          // Idempotent insertion protected by @@unique([documentId, alertType])
          await prisma.supplierDocumentAlert.create({
            data: {
              documentId: doc.id,
              alertType,
              targetDate: doc.expirationDate,
              sentAt: new Date(),
              status: 'SENT',
            },
          });
          alertsCreated++;
        } catch (error: any) {
          // Unique constraint violation P2002 means alert was already sent -> skip silently
          if (error?.code !== 'P2002') {
            console.error(`Failed to record alert ${alertType} for document ${doc.id}:`, error);
          }
        }
      }
    }

    if (affectedSupplierIds.size > 0) {
      const documentService = new SupplierDocumentService();
      for (const supplierId of affectedSupplierIds) {
        await documentService.evaluateSupplierCompliance(supplierId, companyId);
      }
    }

    return {
      alertsCreated,
      expiredDocumentsMarked,
      evaluatedDocumentsCount: documents.length,
      timestamp: new Date().toISOString(),
    };
  }
}

