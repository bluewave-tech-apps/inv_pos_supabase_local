/**
 * Supplier Reports & Analytics Integration Tests
 * Feature: 009-supplier-management (US10: T077)
 * @module test/suppliers/reports-analytics.spec
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { SupplierReportsService } from '@/modules/suppliers/services/supplier-reports.service';
import { SupplierService } from '@/modules/suppliers/services/supplier.service';
import { SupplierDocumentService } from '@/modules/suppliers/services/supplier-document.service';
import { PurchaseOrderService } from '@/modules/purchasing/services/purchase-order.service';
import { SupplierStatus } from '@/modules/suppliers/types/supplier.types';
import { Decimal } from 'decimal.js';

describe('Supplier Reports & Analytics Service (US10)', () => {
  const reportsService = new SupplierReportsService();
  const supplierService = new SupplierService();
  const docService = new SupplierDocumentService();
  const poService = new PurchaseOrderService();

  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let employeeId: bigint;
  let baseUomId: bigint;
  let productId: bigint;

  let supplierAId: bigint;
  let supplierBId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    // 1. Company, Branch, Warehouse
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    const branch = await prisma.branch.findFirstOrThrow({ where: { companyId } });
    branchId = branch.id;

    const warehouse = await prisma.warehouse.findFirstOrThrow({ where: { branchId } });
    warehouseId = warehouse.id;

    // 2. Employee
    const employee = await prisma.employee.findFirstOrThrow({
      where: { primaryBranch: { companyId } },
    });
    employeeId = employee.id;

    // 3. Product & Base UOM
    const baseUom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    baseUomId = baseUom.id;
    const category = await prisma.productCategory.findFirstOrThrow();

    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-REP-${suffix}`,
        name: `Reports Test Product ${suffix}`,
        categoryId: category.id,
        baseUomId: baseUom.id,
        primarySku: `SKU-REP-${suffix}`,
      },
    });
    productId = product.id;

    // 4. Create Supplier A (High performer, active)
    const sA = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-REP-A-${suffix}`,
        name: `Reports High Supplier A ${suffix}`,
      },
      employeeId.toString()
    );
    supplierAId = BigInt(sA.id);

    await supplierService.transitionStatus(
      {
        supplierId: supplierAId.toString(),
        toStatus: SupplierStatus.PENDING_APPROVAL,
        reason: 'Submit for review',
      },
      employeeId.toString()
    );
    await supplierService.transitionStatus(
      {
        supplierId: supplierAId.toString(),
        toStatus: SupplierStatus.ACTIVE,
        reason: 'Approved for active operations',
      },
      employeeId.toString()
    );

    // Update score on Supplier A
    await prisma.supplier.update({
      where: { id: supplierAId },
      data: { evaluationScore: new Decimal(95.0), evaluationGrade: 'A' },
    });

    // 5. Create Supplier B (Average performer, active)
    const sB = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-REP-B-${suffix}`,
        name: `Reports Mid Supplier B ${suffix}`,
      },
      employeeId.toString()
    );
    supplierBId = BigInt(sB.id);

    await supplierService.transitionStatus(
      {
        supplierId: supplierBId.toString(),
        toStatus: SupplierStatus.PENDING_APPROVAL,
        reason: 'Submit for review',
      },
      employeeId.toString()
    );
    await supplierService.transitionStatus(
      {
        supplierId: supplierBId.toString(),
        toStatus: SupplierStatus.ACTIVE,
        reason: 'Approved for active operations',
      },
      employeeId.toString()
    );

    await prisma.supplier.update({
      where: { id: supplierBId },
      data: { evaluationScore: new Decimal(75.0), evaluationGrade: 'C' },
    });

    // 6. Create Approved PO for Supplier A ($1000)
    const poA = await poService.createPurchaseOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        supplierId: supplierAId.toString(),
        orderDate: new Date().toISOString().split('T')[0],
        lines: [
          {
            lineNumber: 1,
            productId: productId.toString(),
            orderedQuantity: '10.0000',
            purchaseUomId: baseUomId.toString(),
            conversionFactor: '1.000000',
            unitPrice: '100.0000',
          },
        ],
      },
      employeeId.toString()
    );
    await prisma.purchaseOrder.update({
      where: { id: BigInt(poA.id) },
      data: { status: 'APPROVED', grandTotal: new Decimal(1000.0) },
    });

    // 7. Create Approved PO for Supplier B ($500)
    const poB = await poService.createPurchaseOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        supplierId: supplierBId.toString(),
        orderDate: new Date().toISOString().split('T')[0],
        lines: [
          {
            lineNumber: 1,
            productId: productId.toString(),
            orderedQuantity: '5.0000',
            purchaseUomId: baseUomId.toString(),
            conversionFactor: '1.000000',
            unitPrice: '100.0000',
          },
        ],
      },
      employeeId.toString()
    );
    await prisma.purchaseOrder.update({
      where: { id: BigInt(poB.id) },
      data: { status: 'APPROVED', grandTotal: new Decimal(500.0) },
    });

    // 8. Add verified documents for Supplier A
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 90);

    const crDoc = await docService.recordDocumentUpload(
      {
        supplierId: supplierAId.toString(),
        documentType: 'COMMERCIAL_REGISTRATION',
        documentNumber: `CR-${suffix}`,
        fileKey: `suppliers/${supplierAId}/cr.pdf`,
        fileName: 'cr.pdf',
        fileSizeBytes: 1024,
        mimeType: 'application/pdf',
        expirationDate: futureDate.toISOString().split('T')[0],
      },
      { companyId, employeeId }
    );
    await docService.verifyDocument(
      { documentId: crDoc.id, decision: 'VERIFIED' },
      { companyId, employeeId }
    );

    const taxDoc = await docService.recordDocumentUpload(
      {
        supplierId: supplierAId.toString(),
        documentType: 'TAX_CARD',
        documentNumber: `TAX-${suffix}`,
        fileKey: `suppliers/${supplierAId}/tax.pdf`,
        fileName: 'tax.pdf',
        fileSizeBytes: 1024,
        mimeType: 'application/pdf',
        expirationDate: futureDate.toISOString().split('T')[0],
      },
      { companyId, employeeId }
    );
    await docService.verifyDocument(
      { documentId: taxDoc.id, decision: 'VERIFIED' },
      { companyId, employeeId }
    );
  });

  afterAll(async () => {
    const ids = [supplierAId, supplierBId].filter(Boolean);
    if (ids.length > 0) {
      // Cleanup POs, docs
      await prisma.supplierDocumentAlert.deleteMany({
        where: { document: { supplierId: { in: ids } } },
      });
      await prisma.supplierDocument.deleteMany({
        where: { supplierId: { in: ids } },
      });
      await prisma.purchaseOrderLine.deleteMany({
        where: { purchaseOrder: { supplierId: { in: ids } } },
      });
      await prisma.purchaseOrder.deleteMany({
        where: { supplierId: { in: ids } },
      });
    }
    if (productId) {
      await prisma.product.delete({ where: { id: productId } }).catch(() => {});
    }
  });

  it('aggregates supplier spend summary matching purchase order totals', async () => {
    const summaries = await reportsService.getSupplierSpendSummary(companyId);

    const itemA = summaries.find((s) => s.supplierId === supplierAId.toString());
    const itemB = summaries.find((s) => s.supplierId === supplierBId.toString());

    expect(itemA).toBeDefined();
    expect(itemB).toBeDefined();

    expect(parseFloat(itemA!.totalSpendAmount)).toBeGreaterThanOrEqual(1000);
    expect(itemA!.totalPurchaseOrders).toBeGreaterThanOrEqual(1);

    expect(parseFloat(itemB!.totalSpendAmount)).toBeGreaterThanOrEqual(500);
    expect(itemB!.totalPurchaseOrders).toBeGreaterThanOrEqual(1);

    // Supplier A has higher spend than Supplier B
    expect(parseFloat(itemA!.totalSpendAmount)).toBeGreaterThan(parseFloat(itemB!.totalSpendAmount));
  });

  it('accurately constructs compliance tracking matrix', async () => {
    const matrix = await reportsService.getComplianceMatrix(companyId);

    const rowA = matrix.find((r) => r.supplierId === supplierAId.toString());
    const rowB = matrix.find((r) => r.supplierId === supplierBId.toString());

    expect(rowA).toBeDefined();
    expect(rowB).toBeDefined();

    // Supplier A has verified CR & Tax -> Compliant
    expect(rowA!.commercialRegistrationStatus).toBe('VERIFIED');
    expect(rowA!.taxCardStatus).toBe('VERIFIED');
    expect(rowA!.isCompliant).toBe(true);
    expect(rowA!.complianceStatus).toBe('COMPLIANT');
    expect(rowA!.daysToEarliestExpiration).toBeGreaterThan(0);

    // Supplier B has no docs -> Missing -> Non Compliant
    expect(rowB!.commercialRegistrationStatus).toBe('MISSING');
    expect(rowB!.taxCardStatus).toBe('MISSING');
    expect(rowB!.isCompliant).toBe(false);
    expect(rowB!.complianceStatus).toBe('NON_COMPLIANT');
  });

  it('ranks suppliers properly in performance leaderboard', async () => {
    const leaderboard = await reportsService.getPerformanceLeaderboard(companyId);

    const rankA = leaderboard.find((r) => r.supplierId === supplierAId.toString());
    const rankB = leaderboard.find((r) => r.supplierId === supplierBId.toString());

    expect(rankA).toBeDefined();
    expect(rankB).toBeDefined();

    expect(rankA!.overallScore).toBe(95);
    expect(rankA!.grade).toBe('A');

    expect(rankB!.overallScore).toBe(75);
    expect(rankB!.grade).toBe('C');

    expect(rankA!.rank).toBeLessThan(rankB!.rank);
  });

  it('generates executive analytics dashboard metrics', async () => {
    const dashboard = await reportsService.getAnalyticsDashboard(companyId);

    expect(dashboard.totalSuppliersCount).toBeGreaterThanOrEqual(2);
    expect(dashboard.activeSuppliersCount).toBeGreaterThanOrEqual(2);
    expect(parseFloat(dashboard.totalYtdSpendAmount)).toBeGreaterThan(0);
    expect(dashboard.topSuppliers.length).toBeGreaterThan(0);
  });

  it('exports formatted CSV dataset for spend and compliance', async () => {
    const spendExport = await reportsService.generateExportData(companyId, {
      reportType: 'SPEND',
      format: 'CSV',
    });

    expect(spendExport.filename).toContain('supplier_spend_report');
    expect(spendExport.contentType).toBe('text/csv');
    expect(spendExport.data).toContain('Supplier Code,Supplier Name,Category');
    expect(spendExport.data).toContain(`SUP-REP-A-${suffix}`);

    const complianceExport = await reportsService.generateExportData(companyId, {
      reportType: 'COMPLIANCE',
      format: 'CSV',
    });

    expect(complianceExport.filename).toContain('supplier_compliance_report');
    expect(complianceExport.data).toContain('CR Status,CR Expiry');
    expect(complianceExport.data).toContain('COMPLIANT');
  });
});
