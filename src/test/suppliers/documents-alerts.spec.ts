/**
 * Unit & Integration Tests: Compliance Documents & Idempotent Expiration Alerting
 * Feature: 009-supplier-management (US6: T061)
 */

import { describe, it, expect, beforeAll } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { SupplierService } from "@/modules/suppliers/services/supplier.service";
import { SupplierDocumentService } from "@/modules/suppliers/services/supplier-document.service";
import { SupplierDocumentMonitorService } from "@/modules/suppliers/services/supplier-document-monitor.service";
import { ComplianceStatus } from "@/modules/suppliers/types/supplier.types";

describe("US6: Supplier Compliance Documents & Expiration Alerting", () => {
  const supplierService = new SupplierService();
  const documentService = new SupplierDocumentService();
  const monitorService = new SupplierDocumentMonitorService();

  let companyId: bigint;
  let employee1Id: bigint;
  let employee2Id: bigint;
  let supplierId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    // 1. Company & Employees
    const company = await prisma.company.findFirstOrThrow({
      where: { isActive: true },
    });
    companyId = company.id;

    const employees = await prisma.employee.findMany({
      where: { primaryBranch: { companyId } },
      take: 2,
    });
    employee1Id = employees[0].id;
    employee2Id = employees.length > 1 ? employees[1].id : employees[0].id;

    // 2. Create Supplier
    const supplier = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-DOC-${suffix}`,
        name: `Compliance Vendor ${suffix}`,
      },
      employee1Id.toString(),
    );
    supplierId = BigInt(supplier.id);
  });

  it("records document upload with metadata and initial PENDING verification status", async () => {
    const doc = await documentService.recordDocumentUpload(
      {
        supplierId: supplierId.toString(),
        documentType: "COMMERCIAL_REGISTRATION",
        documentNumber: `CR-${suffix}`,
        fileKey: `suppliers/${supplierId}/cr-${suffix}.pdf`,
        fileName: "commercial_registration.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 1048576, // 1 MB
        issueDate: "2026-01-01",
        expirationDate: "2026-12-31",
        isMandatory: true,
      },
      { companyId, employeeId: employee1Id },
    );

    expect(doc.id).toBeDefined();
    expect(doc.verificationStatus).toBe("PENDING");
    expect(doc.isMandatory).toBe(true);
    expect(doc.fileName).toBe("commercial_registration.pdf");
  });

  it("verifies compliance document and records verifier audit timestamp", async () => {
    const docs = await documentService.listSupplierDocuments(
      supplierId,
      companyId,
    );
    expect(docs.length).toBeGreaterThan(0);
    const docId = BigInt(docs[0].id);

    const verified = await documentService.verifyDocument(
      {
        documentId: docId.toString(),
        decision: "VERIFIED",
      },
      { companyId, employeeId: employee2Id },
    );

    expect(verified.verificationStatus).toBe("VERIFIED");
    expect(verified.verifiedAt).toBeDefined();
    expect(verified.verifiedByEmployeeName).toBeDefined();
  });

  it("handles rejection with mandatory reason", async () => {
    // Upload a secondary document (Tax Certificate)
    const doc2 = await documentService.recordDocumentUpload(
      {
        supplierId: supplierId.toString(),
        documentType: "TAX_CERTIFICATE",
        documentNumber: `TAX-CERT-${suffix}`,
        fileKey: `suppliers/${supplierId}/tax-${suffix}.pdf`,
        fileName: "tax_certificate.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 524288,
        issueDate: "2026-01-01",
        expirationDate: "2026-06-30",
        isMandatory: false,
      },
      { companyId, employeeId: employee1Id },
    );

    // Rejection without reason fails
    await expect(
      documentService.verifyDocument(
        {
          documentId: doc2.id,
          decision: "REJECTED",
          rejectionReason: "",
        },
        { companyId, employeeId: employee2Id },
      ),
    ).rejects.toThrow(/rejection reason/i);

    // Rejection with reason succeeds
    const rejected = await documentService.verifyDocument(
      {
        documentId: doc2.id,
        decision: "REJECTED",
        rejectionReason:
          "Blurred official stamp and unreadable tax identifier.",
      },
      { companyId, employeeId: employee2Id },
    );

    expect(rejected.verificationStatus).toBe("REJECTED");
    expect(rejected.rejectionReason).toContain("Blurred official stamp");
  });

  it("runs expiration monitor sweep and generates idempotent advance alerts", async () => {
    // Create a document expiring in exactly 5 days (triggers 7-day alert)
    const inFiveDays = new Date();
    inFiveDays.setDate(inFiveDays.getDate() + 5);

    const expiringDoc = await documentService.recordDocumentUpload(
      {
        supplierId: supplierId.toString(),
        documentType: "QUALITY_CERTIFICATE",
        documentNumber: `QC-${suffix}`,
        fileKey: `suppliers/${supplierId}/qc-${suffix}.pdf`,
        fileName: "quality_iso9001.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 204800,
        expirationDate: inFiveDays.toISOString().split("T")[0],
        isMandatory: true,
      },
      { companyId, employeeId: employee1Id },
    );

    // First sweep run: should dispatch 7-day and 30-day alerts
    const firstSweep = await monitorService.runExpirationSweep(companyId);
    expect(firstSweep.alertsCreated).toBeGreaterThan(0);

    // Second sweep run: must be strictly IDEMPOTENT (0 new alerts for same document/threshold)
    const secondSweep = await monitorService.runExpirationSweep(companyId);
    expect(secondSweep.alertsCreated).toBe(0);

    // Verify database record has unique constraint
    const alerts = await prisma.supplierDocumentAlert.findMany({
      where: { documentId: BigInt(expiringDoc.id) },
    });
    expect(alerts.length).toBeGreaterThanOrEqual(1);
  });

  it("detects expired mandatory documents and updates supplier compliance status", async () => {
    // Create an expired mandatory document (expired yesterday)
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const expiredDoc = await documentService.recordDocumentUpload(
      {
        supplierId: supplierId.toString(),
        documentType: "IMPORT_LICENSE",
        documentNumber: `IMP-${suffix}`,
        fileKey: `suppliers/${supplierId}/imp-${suffix}.pdf`,
        fileName: "import_license.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 204800,
        expirationDate: yesterday.toISOString().split("T")[0],
        isMandatory: true,
      },
      { companyId, employeeId: employee1Id },
    );

    // Verify compliance status check
    const compliance = await documentService.evaluateSupplierCompliance(
      supplierId,
      companyId,
    );

    expect(compliance.hasExpiredMandatory).toBe(true);
    expect(compliance.complianceStatus).toBe(
      ComplianceStatus.EXPIRED_DOCUMENTS,
    );

    // Supplier table record updated
    const supplierRecord = await prisma.supplier.findUniqueOrThrow({
      where: { id: supplierId },
    });
    expect(supplierRecord.complianceStatus).toBe(
      ComplianceStatus.EXPIRED_DOCUMENTS,
    );
  });
});
