/**
 * DTO mapper transforming Prisma RefundRequest & child records into serializable contracts.
 */

import Decimal from 'decimal.js'
import type { RefundRequestDTO } from '../types/refund.types'

type DecimalLike = string | number | { toString(): string }

function fmt4(val: DecimalLike | null | undefined): string {
  if (val === null || val === undefined) return '0.0000'
  return new Decimal(val.toString()).toFixed(4)
}

function fmt6(val: DecimalLike | null | undefined): string {
  if (val === null || val === undefined) return '1.000000'
  return new Decimal(val.toString()).toFixed(6)
}

// biome-ignore lint/suspicious/noExplicitAny: Prisma RefundRequest include graph varies by caller
export function mapRefundToDto(record: any): RefundRequestDTO {
  return {
    id: record.id.toString(),
    companyId: record.companyId.toString(),
    refundNumber: record.refundNumber,
    salesInvoiceId: record.salesInvoiceId ? record.salesInvoiceId.toString() : null,
    salesOrderId: record.salesOrderId ? record.salesOrderId.toString() : null,
    customerId: record.customerId ? record.customerId.toString() : null,
    branchId: record.branchId.toString(),
    storeId: record.storeId ?? null,
    posTerminalId: record.posTerminalId ?? null,
    cashSessionId: record.cashSessionId ? record.cashSessionId.toString() : null,
    registerSessionId: record.registerSessionId ? record.registerSessionId.toString() : null,
    salesChannelId: record.salesChannelId ?? null,
    salesReturnId: record.salesReturnId ? record.salesReturnId.toString() : null,
    exchangeId: record.exchangeId ? record.exchangeId.toString() : null,
    replacementInvoiceId: record.replacementInvoiceId
      ? record.replacementInvoiceId.toString()
      : null,
    refundSource: record.refundSource,
    refundType: record.refundType,
    status: record.status,
    paymentStatus: record.paymentStatus,
    inventoryStatus: record.inventoryStatus,
    requiresPhysicalReturn: Boolean(record.requiresPhysicalReturn),
    requiresInspection: Boolean(record.requiresInspection),
    isWithoutInvoice: Boolean(record.isWithoutInvoice),
    policyOverrideApplied: Boolean(record.policyOverrideApplied),
    policyOverrideReason: record.policyOverrideReason ?? null,
    currencyId: Number(record.currencyId),
    exchangeRate: fmt6(record.exchangeRate),
    subtotal: fmt4(record.subtotal),
    discountAmount: fmt4(record.discountAmount),
    promotionClawbackAmount: fmt4(record.promotionClawbackAmount),
    taxAmount: fmt4(record.taxAmount),
    totalAmount: fmt4(record.totalAmount),
    approvedAmount: fmt4(record.approvedAmount),
    refundedAmount: fmt4(record.refundedAmount),
    reasonId: record.reasonId ? record.reasonId.toString() : null,
    notes: record.notes ?? null,
    createdBy: record.createdBy.toString(),
    submittedAt: record.submittedAt ? new Date(record.submittedAt).toISOString() : null,
    approvedBy: record.approvedBy ? record.approvedBy.toString() : null,
    approvedAt: record.approvedAt ? new Date(record.approvedAt).toISOString() : null,
    completedAt: record.completedAt ? new Date(record.completedAt).toISOString() : null,
    cancelledAt: record.cancelledAt ? new Date(record.cancelledAt).toISOString() : null,
    closedAt: record.closedAt ? new Date(record.closedAt).toISOString() : null,
    createdAt: new Date(record.createdAt).toISOString(),
    updatedAt: new Date(record.updatedAt).toISOString(),
    customerName: record.customer?.name ?? null,
    branchName: record.branch?.name ?? null,
    createdByName: record.createdByEmployee
      ? `${record.createdByEmployee.firstName} ${record.createdByEmployee.lastName}`.trim()
      : null,
    approvedByName: record.approvedByEmployee
      ? `${record.approvedByEmployee.firstName} ${record.approvedByEmployee.lastName}`.trim()
      : null,
    reasonNameEn: record.reason?.nameEn ?? null,
    reasonNameAr: record.reason?.nameAr ?? null,
    reasonCode: record.reason?.code ?? null,
    invoiceNumber: record.salesInvoice?.invoiceNumber ?? null,
    salesInvoiceNumber: record.salesInvoice?.invoiceNumber ?? null,
    orderNumber: record.salesOrder?.orderNumber ?? null,
    storeName: record.store?.name ?? null,
    replacementInvoiceNumber: record.exchange?.replacementInvoice?.invoiceNumber ?? null,
    items: (record.items ?? []).map((it: any) => ({
      id: it.id.toString(),
      refundId: it.refundId.toString(),
      salesItemId: it.salesItemId ? it.salesItemId.toString() : null,
      salesOrderLineId: it.salesOrderLineId ? it.salesOrderLineId.toString() : null,
      productId: it.productId.toString(),
      variantId: it.variantId ? it.variantId.toString() : null,
      inventoryItemId: it.inventoryItemId.toString(),
      unitId: it.unitId.toString(),
      quantity: fmt4(it.quantity),
      receivedQuantity: fmt4(it.receivedQuantity),
      disposedQuantity: fmt4(it.disposedQuantity),
      unitPrice: fmt4(it.unitPrice),
      discountAmount: fmt4(it.discountAmount),
      promotionClawbackAmount: fmt4(it.promotionClawbackAmount),
      taxAmount: fmt4(it.taxAmount),
      refundAmount: fmt4(it.refundAmount),
      reasonId: it.reasonId ? it.reasonId.toString() : null,
      condition: it.condition,
      batchId: it.batchId ? it.batchId.toString() : null,
      serialNumbers: Array.isArray(it.serialNumbers) ? it.serialNumbers : null,
      notes: it.notes ?? null,
      productName: it.product?.name ?? null,
      sku: it.variant?.sku ?? it.product?.primarySku ?? null,
    })),
    approvals: (record.approvals ?? []).map((ap: any) => ({
      id: ap.id.toString(),
      refundId: ap.refundId.toString(),
      approvalLevel: ap.approvalLevel,
      policyRuleId: ap.policyRuleId ?? null,
      requestedBy: ap.requestedBy.toString(),
      requestedByName: ap.requestedByEmployee
        ? `${ap.requestedByEmployee.firstName} ${ap.requestedByEmployee.lastName}`.trim()
        : null,
      assignedApproverId: ap.assignedApproverId ? ap.assignedApproverId.toString() : null,
      assignedApproverName: ap.assignedApproverEmployee
        ? `${ap.assignedApproverEmployee.firstName} ${ap.assignedApproverEmployee.lastName}`.trim()
        : null,
      approvedBy: ap.approvedBy ? ap.approvedBy.toString() : null,
      approvedByName: ap.approvedByEmployee
        ? `${ap.approvedByEmployee.firstName} ${ap.approvedByEmployee.lastName}`.trim()
        : null,
      decision: ap.decision,
      comments: ap.comments ?? null,
      decidedAt: ap.decidedAt ? new Date(ap.decidedAt).toISOString() : null,
      createdAt: new Date(ap.createdAt).toISOString(),
    })),
    payments: (record.payments ?? []).map((p: any) => ({
      id: p.id.toString(),
      refundId: p.refundId.toString(),
      originalPaymentId: p.originalPaymentId ? p.originalPaymentId.toString() : null,
      paymentTransactionId: p.paymentTransactionId ? p.paymentTransactionId.toString() : null,
      refundTransactionId: p.refundTransactionId ? p.refundTransactionId.toString() : null,
      cashMovementId: p.cashMovementId ? p.cashMovementId.toString() : null,
      paymentMethod: p.paymentMethod,
      amount: fmt4(p.amount),
      currencyId: Number(p.currencyId),
      status: p.status,
      externalReference: p.externalReference ?? null,
      idempotencyKey: p.idempotencyKey,
      isReconciled: Boolean(p.isReconciled),
      processedAt: p.processedAt ? new Date(p.processedAt).toISOString() : null,
      createdAt: new Date(p.createdAt).toISOString(),
      attempts: (p.attempts ?? []).map((a: any) => ({
        id: a.id.toString(),
        attemptNumber: a.attemptNumber,
        status: a.status,
        providerName: a.providerName,
        providerReference: a.providerReference ?? null,
        errorCode: a.errorCode ?? null,
        errorMessage: a.errorMessage ?? null,
        attemptedAt: new Date(a.attemptedAt).toISOString(),
      })),
    })),
    inspections: (record.inspections ?? []).map((ins: any) => ({
      id: ins.id.toString(),
      refundItemId: ins.refundItemId.toString(),
      warehouseId: ins.warehouseId.toString(),
      inspectedBy: ins.inspectedBy.toString(),
      inspectionStatus: ins.inspectionStatus,
      productCondition: ins.productCondition,
      inspectedQuantity: fmt4(ins.inspectedQuantity),
      inspectionNotes: ins.inspectionNotes ?? null,
      inspectedAt: new Date(ins.inspectedAt).toISOString(),
    })),
    dispositions: (record.dispositions ?? []).map((d: any) => ({
      id: d.id.toString(),
      refundItemId: d.refundItemId.toString(),
      warehouseId: d.warehouseId.toString(),
      warehouseLocationId: d.warehouseLocationId ? d.warehouseLocationId.toString() : null,
      dispositionType: d.dispositionType,
      quantity: fmt4(d.quantity),
      inventoryMovementId: d.inventoryMovementId ? d.inventoryMovementId.toString() : null,
      purchaseReturnId: d.purchaseReturnId ? d.purchaseReturnId.toString() : null,
      processedAt: new Date(d.processedAt).toISOString(),
    })),
    statusHistory: (record.statusHistory ?? []).map((h: any) => ({
      id: h.id.toString(),
      previousStatus: h.previousStatus ?? null,
      newStatus: h.newStatus,
      changedBy: h.changedBy.toString(),
      changedByName: h.changedByEmp
        ? `${h.changedByEmp.firstName} ${h.changedByEmp.lastName}`.trim()
        : null,
      changeReason: h.changeReason ?? null,
      metadata: h.metadata ?? null,
      createdAt: new Date(h.createdAt).toISOString(),
    })),
  }
}
