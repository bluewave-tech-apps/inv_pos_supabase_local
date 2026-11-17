/**
 * Stock Count Reporting & Analytics Service
 * Computes Inventory Accuracy Rate (IRA), Shrinkage rankings, Employee KPIs, and POS lock duration impacts.
 * Feature: 019-stock-count-management (T066)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import {
  StockCountReportFilterSchema,
  type StockCountReportFilterInput,
} from '../schemas/count-reports.schema';
import {
  toCountDecimal,
  formatCost4,
  formatQty4,
  formatPercent2,
} from '../utils/count-math';

export class CountReportsService {
  /**
   * Generate Inventory Record Accuracy (IRA) Report
   * Formula: IRA (%) = (Matching Lines / Total Lines Counted) * 100%
   */
  async generateAccuracyReport(input: StockCountReportFilterInput) {
    const filter = StockCountReportFilterSchema.parse(input);

    const whereSession: Prisma.InventoryCountSessionWhereInput = {
      companyId: BigInt(filter.companyId),
      warehouseId: filter.warehouseId ? BigInt(filter.warehouseId) : undefined,
      createdAt: {
        gte: filter.startDate ? new Date(filter.startDate) : undefined,
        lte: filter.endDate ? new Date(filter.endDate) : undefined,
      },
      status: { in: ['APPROVED', 'POSTED', 'CLOSED'] as any },
    };

    const sessions = await prisma.inventoryCountSession.findMany({
      where: whereSession,
      include: {
        warehouse: { select: { name: true, warehouseCode: true } },
        variances: true,
      },
    });

    let totalLinesCounted = 0;
    let perfectMatchLines = 0;
    let totalDiscrepancyValue = toCountDecimal(0);
    let totalNetVarianceValue = toCountDecimal(0);

    const sessionBreakdowns = sessions.map((s) => {
      let sessionMatches = 0;
      let sessionLines = s.variances.length;
      let sessionDiscrepancyVal = toCountDecimal(0);

      for (const v of s.variances) {
        const qty = toCountDecimal(v.varianceQuantity);
        const val = toCountDecimal(v.varianceValue);

        if (qty.isZero()) {
          sessionMatches++;
          perfectMatchLines++;
        }
        totalLinesCounted++;
        sessionDiscrepancyVal = sessionDiscrepancyVal.plus(val.abs());
        totalDiscrepancyValue = totalDiscrepancyValue.plus(val.abs());
        totalNetVarianceValue = totalNetVarianceValue.plus(val);
      }

      const sessionIra =
        sessionLines > 0 ? (sessionMatches / sessionLines) * 100 : 100;

      return {
        sessionId: s.id,
        sessionNumber: s.sessionNumber,
        name: s.name,
        warehouseName: s.warehouse.name,
        warehouseCode: s.warehouse.warehouseCode,
        countType: s.countType,
        totalLines: sessionLines,
        matchedLines: sessionMatches,
        accuracyRate: sessionIra.toFixed(2),
        discrepancyValue: formatCost4(sessionDiscrepancyVal),
        completedAt: s.completedAt,
      };
    });

    const overallIra =
      totalLinesCounted > 0
        ? (perfectMatchLines / totalLinesCounted) * 100
        : 100;

    return {
      overallIra: overallIra.toFixed(2),
      totalLinesCounted,
      perfectMatchLines,
      discrepancyLinesCount: totalLinesCounted - perfectMatchLines,
      totalDiscrepancyValue: formatCost4(totalDiscrepancyValue),
      totalNetVarianceValue: formatCost4(totalNetVarianceValue),
      sessionBreakdowns,
    };
  }

  /**
   * Generate Shrinkage & Loss Ranking Report
   * Ranks items with confirmed shortage losses
   */
  async generateShrinkageReport(input: StockCountReportFilterInput) {
    const filter = StockCountReportFilterSchema.parse(input);

    const where: Prisma.InventoryCountVarianceWhereInput = {
      countSession: {
        companyId: BigInt(filter.companyId),
        warehouseId: filter.warehouseId ? BigInt(filter.warehouseId) : undefined,
        createdAt: {
          gte: filter.startDate ? new Date(filter.startDate) : undefined,
          lte: filter.endDate ? new Date(filter.endDate) : undefined,
        },
      },
      varianceQuantity: { lt: 0 }, // Shortage only
    };

    const variances = await prisma.inventoryCountVariance.findMany({
      where,
      include: {
        inventoryItem: {
          include: {
            productVariant: {
              include: { product: true },
            },
          },
        },
        countSession: {
          include: { warehouse: true },
        },
      },
    });

    // Aggregate by inventory item
    const itemMap = new Map<
      string,
      {
        inventoryItemId: string;
        itemCode: string;
        productName: string;
        variantName: string;
        shortageQuantity: number;
        totalLossValue: number;
        incidentsCount: number;
      }
    >();

    for (const v of variances) {
      const key = v.inventoryItemId.toString();
      const existing = itemMap.get(key) || {
        inventoryItemId: key,
        itemCode: v.inventoryItem.inventoryCode,
        productName: v.inventoryItem.productVariant.product.name,
        variantName: v.inventoryItem.productVariant.variantName,
        shortageQuantity: 0,
        totalLossValue: 0,
        incidentsCount: 0,
      };

      const shortage = toCountDecimal(v.varianceQuantity).abs().toNumber();
      const loss = toCountDecimal(v.varianceValue).abs().toNumber();

      existing.shortageQuantity += shortage;
      existing.totalLossValue += loss;
      existing.incidentsCount += 1;

      itemMap.set(key, existing);
    }

    const items = Array.from(itemMap.values()).sort(
      (a, b) => b.totalLossValue - a.totalLossValue
    );

    const totalShrinkageValue = items.reduce((sum, i) => sum + i.totalLossValue, 0);

    return {
      totalShrinkageValue: totalShrinkageValue.toFixed(4),
      itemsCount: items.length,
      items: items.map((i) => ({
        ...i,
        shortageQuantity: i.shortageQuantity.toFixed(4),
        totalLossValue: i.totalLossValue.toFixed(4),
      })),
    };
  }

  /**
   * Generate Employee Counting Performance Report
   */
  async generateEmployeePerformanceReport(input: StockCountReportFilterInput) {
    const filter = StockCountReportFilterSchema.parse(input);

    const entries = await prisma.inventoryCountEntry.findMany({
      where: {
        countSession: {
          companyId: BigInt(filter.companyId),
          warehouseId: filter.warehouseId ? BigInt(filter.warehouseId) : undefined,
          createdAt: {
            gte: filter.startDate ? new Date(filter.startDate) : undefined,
            lte: filter.endDate ? new Date(filter.endDate) : undefined,
          },
        },
      },
      include: {
        counterEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
          },
        },
      },
    });

    const empMap = new Map<
      string,
      {
        employeeId: string;
        employeeNumber: string;
        fullName: string;
        totalEntries: number;
        totalUnitsCounted: number;
      }
    >();

    for (const e of entries) {
      const key = e.counterEmployeeId.toString();
      const existing = empMap.get(key) || {
        employeeId: key,
        employeeNumber: e.counterEmployee.employeeNumber || '—',
        fullName: `${e.counterEmployee.firstName} ${e.counterEmployee.lastName}`.trim(),
        totalEntries: 0,
        totalUnitsCounted: 0,
      };

      existing.totalEntries += 1;
      existing.totalUnitsCounted += toCountDecimal(e.physicalQuantity).toNumber();
      empMap.set(key, existing);
    }

    return Array.from(empMap.values()).map((emp) => ({
      ...emp,
      totalUnitsCounted: emp.totalUnitsCounted.toFixed(4),
    }));
  }

  /**
   * Generate POS Lock Impact & Duration Report
   */
  async generatePosLockImpactReport(input: StockCountReportFilterInput) {
    const filter = StockCountReportFilterSchema.parse(input);

    const locks = await prisma.inventoryCountOperationalLock.findMany({
      where: {
        companyId: BigInt(filter.companyId),
        warehouseId: filter.warehouseId ? BigInt(filter.warehouseId) : undefined,
        activatedAt: {
          gte: filter.startDate ? new Date(filter.startDate) : undefined,
          lte: filter.endDate ? new Date(filter.endDate) : undefined,
        },
      },
      include: {
        warehouse: { select: { name: true, warehouseCode: true } },
        countSession: { select: { sessionNumber: true, name: true } },
      },
      orderBy: { activatedAt: 'desc' },
    });

    let totalDurationMinutes = 0;
    let emergencyReleaseCount = 0;

    const lockSummaries = locks.map((l) => {
      const start = new Date(l.activatedAt).getTime();
      const end = l.releasedAt ? new Date(l.releasedAt).getTime() : Date.now();
      const durationMin = Math.round((end - start) / (1000 * 60));

      totalDurationMinutes += durationMin;
      if (l.isEmergencyRelease) emergencyReleaseCount++;

      return {
        lockId: l.id,
        sessionNumber: l.countSession.sessionNumber,
        warehouseName: l.warehouse.name,
        lockMode: l.lockMode,
        status: l.status,
        activatedAt: l.activatedAt,
        releasedAt: l.releasedAt,
        durationMinutes: durationMin,
        isEmergencyRelease: l.isEmergencyRelease,
        releaseReason: l.releaseReason,
      };
    });

    const avgDurationMin =
      locks.length > 0 ? Math.round(totalDurationMinutes / locks.length) : 0;

    return {
      totalLocksRecorded: locks.length,
      averageDurationMinutes: avgDurationMin,
      totalEmergencyReleases: emergencyReleaseCount,
      locks: lockSummaries,
    };
  }

  /**
   * Export report data to CSV
   */
  exportToCsv(headers: string[], rows: (string | number)[][]): string {
    const escapeCsv = (val: string | number) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const lines = [headers.map(escapeCsv).join(',')];
    for (const row of rows) {
      lines.push(row.map(escapeCsv).join(','));
    }
    return lines.join('\n');
  }
}

export const countReportsService = new CountReportsService();
