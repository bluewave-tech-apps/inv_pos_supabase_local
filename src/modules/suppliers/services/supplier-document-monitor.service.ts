/**
 * Supplier Compliance Document Expiration Monitor Service
 * Feature: 009-supplier-management (US6: T064)
 * Runs idempotent sweeps creating 30/7/1-day advance alerts without duplicate replay.
 * @module modules/suppliers/services/supplier-document-monitor.service
 */

import { prisma } from '@/lib/db/prisma';

export interface ExpirationSweepResult {
  alertsCreated: number;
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

    for (const doc of documents) {
      if (!doc.expirationDate) continue;

      const exp = new Date(doc.expirationDate);
      const diffMs = exp.getTime() - now.getTime();
      const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      // Determine applicable alert types
      const applicableAlerts: string[] = [];
      if (daysRemaining <= 0) {
        applicableAlerts.push('EXPIRED');
      }
      if (daysRemaining <= 1) {
        applicableAlerts.push('EXPIRATION_1_DAY');
      }
      if (daysRemaining <= 7) {
        applicableAlerts.push('EXPIRATION_7_DAYS');
      }
      if (daysRemaining <= 30) {
        applicableAlerts.push('EXPIRATION_30_DAYS');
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
          if (error.code !== 'P2002') {
            console.error(`Failed to record alert ${alertType} for document ${doc.id}:`, error);
          }
        }
      }
    }

    return {
      alertsCreated,
      evaluatedDocumentsCount: documents.length,
      timestamp: new Date().toISOString(),
    };
  }
}

