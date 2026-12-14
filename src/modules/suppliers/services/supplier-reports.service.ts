/**
 * Supplier Reports & Analytics Service
 * Feature: 009-supplier-management (US10: T079)
 * @module modules/suppliers/services/supplier-reports.service
 */

import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';
import { parseBigIntId } from '../utils/supplier-auth.server';
import type {
  SupplierReportFilter,
  SupplierSpendSummaryDTO,
  SupplierComplianceMatrixRowDTO,
  SupplierPerformanceLeaderboardItemDTO,
  SupplierAnalyticsDashboardDTO,
} from '../types/supplier.types';
import type { ExportSupplierReportInput } from '../schemas/supplier-reports.schema';

const FORMULA_INJECTION_PREFIX_RE = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '""';
  }
  let text = String(value);
  if (FORMULA_INJECTION_PREFIX_RE.test(text) || FORMULA_INJECTION_PREFIX_RE.test(text.trimStart())) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

function pickPreferredDocument<
  T extends { verificationStatus: string; verifiedAt?: Date | null; updatedAt?: Date; createdAt: Date },
>(docs: T[]): T | undefined {
  if (docs.length === 0) return undefined;
  const sorted = [...docs].sort((a, b) => {
    const aVerified = a.verificationStatus === 'VERIFIED' ? 1 : 0;
    const bVerified = b.verificationStatus === 'VERIFIED' ? 1 : 0;
    if (aVerified !== bVerified) return bVerified - aVerified;
    const aTime = (a.verifiedAt ?? a.updatedAt ?? a.createdAt).getTime();
    const bTime = (b.verifiedAt ?? b.updatedAt ?? b.createdAt).getTime();
    return bTime - aTime;
  });
  return sorted[0];
}

export class SupplierReportsService {
  /**
   * Aggregate supplier spend across approved/active purchase orders
   */
  async getSupplierSpendSummary(
    companyId: bigint,
    filter?: SupplierReportFilter
  ): Promise<SupplierSpendSummaryDTO[]> {
    const whereClause: any = {
      companyId,
      status: {
        in: ['APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED'],
      },
    };

    if (filter?.branchId) {
      whereClause.branchId = parseBigIntId(filter.branchId, 'branchId');
    }

    if (filter?.startDate || filter?.endDate) {
      whereClause.orderDate = {};
      if (filter.startDate) whereClause.orderDate.gte = new Date(filter.startDate);
      if (filter.endDate) whereClause.orderDate.lte = new Date(filter.endDate);
    }

    const pos = await prisma.purchaseOrder.findMany({
      where: whereClause,
      include: {
        supplier: {
          include: {
            category: true,
          },
        },
        currency: true,
      },
    });

    // Group POs by supplier
    const supplierSpendMap = new Map<
      string,
      {
        supplierId: string;
        supplierCode: string;
        supplierName: string;
        categoryName: string | null;
        totalPurchaseOrders: number;
        totalSpend: Decimal;
        currencyCode: string;
      }
    >();

    let grandTotal = new Decimal(0);

    for (const po of pos) {
      if (!po.supplier) continue;

      if (filter?.categoryId && po.supplier.categoryId?.toString() !== filter.categoryId) {
        continue;
      }

      const sId = po.supplierId.toString();
      const amount = new Decimal((po.grandTotal || 0).toString());
      grandTotal = grandTotal.plus(amount);

      const existing = supplierSpendMap.get(sId);
      if (!existing) {
        supplierSpendMap.set(sId, {
          supplierId: sId,
          supplierCode: po.supplier.code,
          supplierName: po.supplier.name,
          categoryName: po.supplier.category?.name || null,
          totalPurchaseOrders: 1,
          totalSpend: amount,
          currencyCode: po.currency?.code || 'EGP',
        });
      } else {
        existing.totalPurchaseOrders += 1;
        existing.totalSpend = existing.totalSpend.plus(amount);
      }
    }

    const results: SupplierSpendSummaryDTO[] = [];

    for (const item of supplierSpendMap.values()) {
      const avgValue = item.totalPurchaseOrders > 0
        ? item.totalSpend.dividedBy(item.totalPurchaseOrders).toDecimalPlaces(2)
        : new Decimal(0);

      const sharePercent = grandTotal.isZero()
        ? 0
        : item.totalSpend.dividedBy(grandTotal).times(100).toDecimalPlaces(1).toNumber();

      results.push({
        supplierId: item.supplierId,
        supplierCode: item.supplierCode,
        supplierName: item.supplierName,
        categoryName: item.categoryName,
        totalPurchaseOrders: item.totalPurchaseOrders,
        totalSpendAmount: item.totalSpend.toFixed(2),
        averageOrderValue: avgValue.toFixed(2),
        currencyCode: item.currencyCode,
        spendSharePercent: sharePercent,
      });
    }

    // Sort descending by total spend
    return results.sort((a, b) => parseFloat(b.totalSpendAmount) - parseFloat(a.totalSpendAmount));
  }

  /**
   * Build compliance tracking matrix across statutory documents
   */
  async getComplianceMatrix(
    companyId: bigint,
    filter?: SupplierReportFilter
  ): Promise<SupplierComplianceMatrixRowDTO[]> {
    const whereSupplier: any = { companyId };

    if (filter?.categoryId) {
      whereSupplier.categoryId = parseBigIntId(filter.categoryId, 'categoryId');
    }
    if (filter?.status) {
      whereSupplier.status = filter.status;
    }

    const suppliers = await prisma.supplier.findMany({
      where: whereSupplier,
      include: {
        documents: true,
      },
      orderBy: { name: 'asc' },
    });

    const now = new Date();
    const rows: SupplierComplianceMatrixRowDTO[] = [];

    for (const s of suppliers) {
      const docs = s.documents;

      // 1. Commercial Registration (prefer latest verified)
      const crDoc = pickPreferredDocument(
        docs.filter((d) => d.documentType === 'COMMERCIAL_REGISTRATION')
      );
      let crStatus: 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'MISSING' = 'MISSING';
      let crExpiry: string | null = null;

      if (crDoc) {
        crExpiry = crDoc.expirationDate ? crDoc.expirationDate.toISOString().split('T')[0] : null;
        if (
          crDoc.verificationStatus === 'EXPIRED' ||
          crDoc.verificationStatus === 'REJECTED' ||
          (crDoc.expirationDate && crDoc.expirationDate < now)
        ) {
          crStatus = 'EXPIRED';
        } else if (crDoc.verificationStatus === 'VERIFIED') {
          crStatus = 'VERIFIED';
        } else {
          crStatus = 'PENDING';
        }
      }

      // 2. Tax Card / Certificate (prefer latest verified)
      const taxDoc = pickPreferredDocument(
        docs.filter((d) => d.documentType === 'TAX_CARD' || d.documentType === 'TAX_CERTIFICATE')
      );
      let taxStatus: 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'MISSING' = 'MISSING';
      let taxExpiry: string | null = null;

      if (taxDoc) {
        taxExpiry = taxDoc.expirationDate ? taxDoc.expirationDate.toISOString().split('T')[0] : null;
        if (
          taxDoc.verificationStatus === 'EXPIRED' ||
          taxDoc.verificationStatus === 'REJECTED' ||
          (taxDoc.expirationDate && taxDoc.expirationDate < now)
        ) {
          taxStatus = 'EXPIRED';
        } else if (taxDoc.verificationStatus === 'VERIFIED') {
          taxStatus = 'VERIFIED';
        } else {
          taxStatus = 'PENDING';
        }
      }

      // 3. Quality Certificate (optional, prefer latest verified)
      const qualityDoc = pickPreferredDocument(
        docs.filter((d) => d.documentType === 'QUALITY_CERTIFICATE')
      );
      let qualityStatus: 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'NOT_APPLICABLE' = 'NOT_APPLICABLE';
      let qualityExpiry: string | null = null;

      if (qualityDoc) {
        qualityExpiry = qualityDoc.expirationDate
          ? qualityDoc.expirationDate.toISOString().split('T')[0]
          : null;
        if (
          qualityDoc.verificationStatus === 'EXPIRED' ||
          qualityDoc.verificationStatus === 'REJECTED' ||
          (qualityDoc.expirationDate && qualityDoc.expirationDate < now)
        ) {
          qualityStatus = 'EXPIRED';
        } else if (qualityDoc.verificationStatus === 'VERIFIED') {
          qualityStatus = 'VERIFIED';
        } else {
          qualityStatus = 'PENDING';
        }
      }

      // Compliance calculation: CR and Tax cannot be MISSING or EXPIRED
      const isCompliant =
        crStatus === 'VERIFIED' &&
        taxStatus === 'VERIFIED' &&
        qualityStatus !== 'EXPIRED';

      // Find earliest expiration among verified docs
      let earliestDays: number | null = null;
      for (const d of docs) {
        if (d.expirationDate && d.verificationStatus === 'VERIFIED') {
          const diffMs = d.expirationDate.getTime() - now.getTime();
          const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
          if (earliestDays === null || diffDays < earliestDays) {
            earliestDays = diffDays;
          }
        }
      }

      rows.push({
        supplierId: s.id.toString(),
        supplierCode: s.code,
        supplierName: s.name,
        complianceStatus: isCompliant ? 'COMPLIANT' : 'NON_COMPLIANT',
        commercialRegistrationStatus: crStatus,
        commercialRegistrationExpiry: crExpiry,
        taxCardStatus: taxStatus,
        taxCardExpiry: taxExpiry,
        qualityCertificateStatus: qualityStatus,
        qualityCertificateExpiry: qualityExpiry,
        isCompliant,
        daysToEarliestExpiration: earliestDays,
      });
    }

    if (filter?.complianceStatus) {
      return rows.filter((r) => r.complianceStatus === filter.complianceStatus);
    }

    return rows;
  }

  /**
   * Supplier performance leaderboard ranked by score
   */
  async getPerformanceLeaderboard(
    companyId: bigint,
    filter?: SupplierReportFilter
  ): Promise<SupplierPerformanceLeaderboardItemDTO[]> {
    const suppliers = await prisma.supplier.findMany({
      where: {
        companyId,
        status: 'ACTIVE',
        ...(filter?.categoryId
          ? { categoryId: parseBigIntId(filter.categoryId, 'categoryId') }
          : {}),
        evaluationScore: filter?.minScore ? { gte: new Decimal(filter.minScore) } : undefined,
      },
      include: {
        category: true,
        purchaseOrders: {
          where: {
            status: { in: ['APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED'] },
          },
          select: {
            id: true,
            status: true,
            lines: {
              select: {
                orderedQuantity: true,
                receivedQuantity: true,
              },
            },
          },
        },
        purchaseReceipts: {
          where: { status: 'POSTED' },
          select: {
            receivedDate: true,
            purchaseOrder: { select: { expectedDeliveryDate: true } },
            lines: { select: { receivedQuantity: true, inspectionStatus: true } },
          },
        },
      },
      orderBy: [{ evaluationScore: { sort: 'desc', nulls: 'last' } }, { name: 'asc' }],
    });

    const sortedSuppliers = [...suppliers].sort((a, b) => {
      const aScore = a.evaluationScore !== null && a.evaluationScore !== undefined
        ? Number(a.evaluationScore)
        : null;
      const bScore = b.evaluationScore !== null && b.evaluationScore !== undefined
        ? Number(b.evaluationScore)
        : null;
      if (aScore === null && bScore === null) return a.name.localeCompare(b.name);
      if (aScore === null) return 1;
      if (bScore === null) return -1;
      return bScore - aScore;
    });

    return sortedSuppliers.map((s, idx) => {
      const receipts = s.purchaseReceipts || [];
      const orders = s.purchaseOrders || [];
      const deliveredOrdersCount = orders.filter(
        (po) => po.status === 'FULLY_RECEIVED' || po.status === 'CLOSED'
      ).length;

      let onTimeRate = s.evaluationScore ? Number(s.evaluationScore) : 0;
      let qualityRate = s.evaluationScore ? Number(s.evaluationScore) : 0;
      if (receipts.length > 0) {
        let onTime = 0;
        let totalQty = new Decimal(0);
        let acceptedQty = new Decimal(0);
        for (const r of receipts) {
          if (
            !r.purchaseOrder?.expectedDeliveryDate ||
            new Date(r.receivedDate) <= new Date(r.purchaseOrder.expectedDeliveryDate)
          ) {
            onTime++;
          }
          for (const l of r.lines || []) {
            const q = new Decimal(l.receivedQuantity.toString());
            totalQty = totalQty.plus(q);
            if (
              l.inspectionStatus === 'PASSED' ||
              l.inspectionStatus === 'CONDITIONALLY_PASSED' ||
              l.inspectionStatus === 'NOT_REQUIRED'
            ) {
              acceptedQty = acceptedQty.plus(q);
            }
          }
        }
        onTimeRate = Math.round((onTime / receipts.length) * 1000) / 10;
        qualityRate = totalQty.isZero()
          ? 100
          : Math.round(acceptedQty.dividedBy(totalQty).times(100).toNumber() * 10) / 10;
      }

      let orderedQty = new Decimal(0);
      let fulfilledQty = new Decimal(0);
      for (const po of orders) {
        for (const l of po.lines || []) {
          orderedQty = orderedQty.plus(l.orderedQuantity.toString());
          fulfilledQty = fulfilledQty.plus(l.receivedQuantity.toString());
        }
      }
      const orderFulfillmentRate = orderedQty.isZero()
        ? 0
        : Math.min(
            100,
            Math.round(fulfilledQty.dividedBy(orderedQty).times(100).toNumber() * 10) / 10
          );

      return {
        rank: idx + 1,
        supplierId: s.id.toString(),
        supplierCode: s.code,
        supplierName: s.name,
        categoryName: s.category?.name || null,
        overallScore: s.evaluationScore ? Number(s.evaluationScore) : 0,
        grade: s.evaluationGrade || 'N/A',
        onTimeDeliveryRate: onTimeRate,
        qualityAcceptanceRate: qualityRate,
        orderFulfillmentRate,
        totalOrdersDelivered: deliveredOrdersCount || receipts.length,
      };
    });
  }

  /**
   * Executive high-level analytics dashboard metrics
   */
  async getAnalyticsDashboard(
    companyId: bigint,
    filter?: SupplierReportFilter
  ): Promise<SupplierAnalyticsDashboardDTO> {
    const [
      totalCount,
      activeCount,
      pendingCount,
      suppliersWithScore,
      complianceRows,
      spendSummaries,
    ] = await Promise.all([
      prisma.supplier.count({ where: { companyId } }),
      prisma.supplier.count({ where: { companyId, status: 'ACTIVE' } }),
      prisma.supplier.count({ where: { companyId, status: 'PENDING_APPROVAL' } }),
      prisma.supplier.findMany({
        where: { companyId, status: 'ACTIVE', evaluationScore: { not: null } },
        select: { evaluationScore: true },
      }),
      this.getComplianceMatrix(companyId, filter),
      this.getSupplierSpendSummary(companyId, filter),
    ]);

    // Average score
    let avgScore = 0;
    if (suppliersWithScore.length > 0) {
      const sum = suppliersWithScore.reduce(
        (acc, curr) => acc + Number(curr.evaluationScore || 0),
        0
      );
      avgScore = Math.round((sum / suppliersWithScore.length) * 10) / 10;
    }

    // Non-compliant count
    const nonCompliantCount = complianceRows.filter((r) => !r.isCompliant).length;

    // Expiring within 30 days
    const expiringDocuments30dCount = complianceRows.filter(
      (r) => r.daysToEarliestExpiration !== null && r.daysToEarliestExpiration <= 30 && r.daysToEarliestExpiration >= 0
    ).length;

    // Total spend
    let totalSpend = new Decimal(0);
    const categorySpendMap = new Map<string, Decimal>();

    for (const item of spendSummaries) {
      const amount = new Decimal(item.totalSpendAmount);
      totalSpend = totalSpend.plus(amount);

      const cat = item.categoryName || 'Uncategorized';
      categorySpendMap.set(cat, (categorySpendMap.get(cat) || new Decimal(0)).plus(amount));
    }

    const spendByCategory = Array.from(categorySpendMap.entries()).map(([categoryName, spend]) => ({
      categoryName,
      spendAmount: spend.toFixed(2),
      percent: totalSpend.isZero()
        ? 0
        : spend.dividedBy(totalSpend).times(100).toDecimalPlaces(1).toNumber(),
    }));

    const topSuppliers = await this.getPerformanceLeaderboard(companyId, filter);

    return {
      totalSuppliersCount: totalCount,
      activeSuppliersCount: activeCount,
      pendingApprovalCount: pendingCount,
      nonCompliantCount,
      expiringDocuments30dCount,
      totalYtdSpendAmount: totalSpend.toFixed(2),
      averageEvaluationScore: avgScore,
      topSuppliers: topSuppliers.slice(0, 5),
      spendByCategory,
    };
  }

  /**
   * Generate CSV format export string
   */
  async generateExportData(
    companyId: bigint,
    options: ExportSupplierReportInput
  ): Promise<{ filename: string; contentType: string; data: string }> {
    const timestamp = new Date().toISOString().split('T')[0];
    const reportType = options.reportType || 'SPEND';

    if (reportType === 'COMPLIANCE') {
      const rows = await this.getComplianceMatrix(companyId, options.filter);
      const headers = [
        'Supplier Code',
        'Supplier Name',
        'Compliance Status',
        'CR Status',
        'CR Expiry',
        'Tax Card Status',
        'Tax Card Expiry',
        'Quality Cert Status',
        'Days to Earliest Expiry',
      ];
      const csvLines = [headers.map(escapeCsvCell).join(',')];

      for (const r of rows) {
        csvLines.push(
          [
            escapeCsvCell(r.supplierCode),
            escapeCsvCell(r.supplierName),
            escapeCsvCell(r.complianceStatus),
            escapeCsvCell(r.commercialRegistrationStatus),
            escapeCsvCell(r.commercialRegistrationExpiry || 'N/A'),
            escapeCsvCell(r.taxCardStatus),
            escapeCsvCell(r.taxCardExpiry || 'N/A'),
            escapeCsvCell(r.qualityCertificateStatus),
            escapeCsvCell(r.daysToEarliestExpiration !== null ? r.daysToEarliestExpiration : 'N/A'),
          ].join(',')
        );
      }

      return {
        filename: `supplier_compliance_report_${timestamp}.csv`,
        contentType: 'text/csv',
        data: csvLines.join('\n'),
      };
    }

    if (reportType === 'LEADERBOARD') {
      const rows = await this.getPerformanceLeaderboard(companyId, options.filter);
      const headers = ['Rank', 'Supplier Code', 'Supplier Name', 'Category', 'Score', 'Grade'];
      const csvLines = [headers.map(escapeCsvCell).join(',')];

      for (const r of rows) {
        csvLines.push(
          [
            escapeCsvCell(r.rank),
            escapeCsvCell(r.supplierCode),
            escapeCsvCell(r.supplierName),
            escapeCsvCell(r.categoryName || 'N/A'),
            escapeCsvCell(r.overallScore),
            escapeCsvCell(r.grade),
          ].join(',')
        );
      }

      return {
        filename: `supplier_leaderboard_${timestamp}.csv`,
        contentType: 'text/csv',
        data: csvLines.join('\n'),
      };
    }

    // Default: SPEND
    const rows = await this.getSupplierSpendSummary(companyId, options.filter);
    const headers = [
      'Supplier Code',
      'Supplier Name',
      'Category',
      'Total POs',
      'Total Spend',
      'Average Order Value',
      'Spend Share %',
      'Currency',
    ];
    const csvLines = [headers.map(escapeCsvCell).join(',')];

    for (const r of rows) {
      csvLines.push(
        [
          escapeCsvCell(r.supplierCode),
          escapeCsvCell(r.supplierName),
          escapeCsvCell(r.categoryName || 'N/A'),
          escapeCsvCell(r.totalPurchaseOrders),
          escapeCsvCell(r.totalSpendAmount),
          escapeCsvCell(r.averageOrderValue),
          escapeCsvCell(r.spendSharePercent),
          escapeCsvCell(r.currencyCode),
        ].join(',')
      );
    }

    return {
      filename: `supplier_spend_report_${timestamp}.csv`,
      contentType: 'text/csv',
      data: csvLines.join('\n'),
    };
  }
}
