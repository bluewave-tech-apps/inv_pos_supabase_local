/**
 * Server Functions for Stock Count Reports & Analytics
 * Feature: 019-stock-count-management (T067)
 */

import { countReportsService } from '../services/count-reports.service';
import type { StockCountReportFilterInput } from '../schemas/count-reports.schema';

export async function getAccuracyReportServer(filter: StockCountReportFilterInput) {
  try {
    const data = await countReportsService.generateAccuracyReport(filter);
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to generate accuracy report' };
  }
}

export async function getShrinkageReportServer(filter: StockCountReportFilterInput) {
  try {
    const data = await countReportsService.generateShrinkageReport(filter);
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to generate shrinkage report' };
  }
}

export async function getEmployeePerformanceReportServer(filter: StockCountReportFilterInput) {
  try {
    const data = await countReportsService.generateEmployeePerformanceReport(filter);
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to generate employee report' };
  }
}

export async function getPosLockImpactReportServer(filter: StockCountReportFilterInput) {
  try {
    const data = await countReportsService.generatePosLockImpactReport(filter);
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to generate POS lock report' };
  }
}

export async function exportReportCsvServer(
  reportType: 'ACCURACY' | 'SHRINKAGE' | 'EMPLOYEE' | 'POS_LOCK',
  filter: StockCountReportFilterInput
) {
  try {
    if (reportType === 'ACCURACY') {
      const data = await countReportsService.generateAccuracyReport(filter);
      const headers = ['Session #', 'Name', 'Warehouse', 'Count Type', 'Total Lines', 'Matched Lines', 'Accuracy Rate (%)', 'Discrepancy Value'];
      const rows = data.sessionBreakdowns.map((s) => [
        s.sessionNumber,
        s.name,
        s.warehouseName,
        s.countType,
        s.totalLines,
        s.matchedLines,
        s.accuracyRate,
        s.discrepancyValue,
      ]);
      const csv = countReportsService.exportToCsv(headers, rows);
      return { success: true, csv, filename: `inventory-accuracy-${Date.now()}.csv` };
    }

    if (reportType === 'SHRINKAGE') {
      const data = await countReportsService.generateShrinkageReport(filter);
      const headers = ['Item Code', 'Product Name', 'Variant', 'Shortage Qty', 'Total Loss Value', 'Incidents'];
      const rows = data.items.map((i) => [
        i.itemCode,
        i.productName,
        i.variantName,
        i.shortageQuantity,
        i.totalLossValue,
        i.incidentsCount,
      ]);
      const csv = countReportsService.exportToCsv(headers, rows);
      return { success: true, csv, filename: `shrinkage-loss-${Date.now()}.csv` };
    }

    return { success: false, error: 'Unsupported export type' };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to export CSV' };
  }
}
