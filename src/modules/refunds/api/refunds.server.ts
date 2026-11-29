/**
 * TanStack Start server functions for Refund Management.
 */

import { createServerFn } from "@tanstack/react-start";
import {
  EligibleApproversQuerySchema,
  ExecuteExchangeSchema,
  InspectRefundItemsSchema,
  PreviewRefundEvaluationSchema,
  ProcessRefundPaymentSchema,
  ReceiveRefundItemsSchema,
  ReconcileRefundPaymentSchema,
  RecordDispositionsSchema,
  RefundReportQuerySchema,
  RetryRefundPaymentSchema,
  ReverseCompletedRefundSchema,
  UpsertRefundPolicySchema,
  UpsertRefundReasonSchema,
  cancelRefundSchema,
  createRefundRequestSchema,
  listRefundsQuerySchema,
  refundApprovalDecisionSchema,
  refundRejectSchema,
  submitRefundSchema,
  updateDraftRefundSchema,
} from "../schemas/refund.schema";
import { serializeJsonSafe } from "../utils/api-response";

export const listRefundsFn = createServerFn({ method: "GET" })
  .validator((data: unknown) => listRefundsQuerySchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.view",
      branchId: data.branchId,
    });
    const result = await refundService.listRefunds(ctx.actor, data);
    return serializeJsonSafe(result);
  });

export const getRefundFn = createServerFn({ method: "GET" })
  .validator((data: { refundId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.view_details",
    });
    const refund = await refundService.getRefundById(ctx.actor, data.refundId);
    return serializeJsonSafe(refund);
  });

export const getEligibleInvoiceFn = createServerFn({ method: "GET" })
  .validator((data: { invoiceIdOrNumber: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.create",
    });
    const invoice = await refundService.getEligibleInvoice(
      ctx.actor,
      data.invoiceIdOrNumber,
    );
    return serializeJsonSafe(invoice);
  });

export const createRefundFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => createRefundRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.create",
      branchId: data.branchId,
    });
    const refund = await refundService.createRefundRequest(ctx.actor, data, {
      requireAssignedApprovers: true,
    });
    return serializeJsonSafe(refund);
  });

export const updateDraftRefundFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: updateDraftRefundSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.edit_draft",
    });
    const refund = await refundService.updateDraftRefund(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(refund);
  });

export const submitRefundFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload?: unknown }) => ({
    refundId: data.refundId,
    payload: data.payload ? submitRefundSchema.parse(data.payload) : undefined,
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.submit",
    });
    const refund = await refundService.submitRefundRequest(
      ctx.actor,
      data.refundId,
      data.payload,
      { requireAssignedApprovers: true },
    );
    return serializeJsonSafe(refund);
  });

export const cancelRefundFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: cancelRefundSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.cancel",
    });
    const refund = await refundService.cancelRefundRequest(
      ctx.actor,
      data.refundId,
      data.payload.reason,
    );
    return serializeJsonSafe(refund);
  });

export const getRefundHistoryFn = createServerFn({ method: "GET" })
  .validator((data: { refundId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.view_history",
    });
    const history = await refundService.getRefundHistory(
      ctx.actor,
      data.refundId,
    );
    return serializeJsonSafe(history);
  });

export const approveRefundFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload?: unknown }) => ({
    refundId: data.refundId,
    payload: refundApprovalDecisionSchema.parse(data.payload ?? {}),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundApprovalService } =
      await import("../services/refund-approval.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.approval.approve",
    });
    const refund = await refundApprovalService.approveRefund(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(refund);
  });

export const rejectRefundFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: refundRejectSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundApprovalService } =
      await import("../services/refund-approval.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.approval.reject",
    });
    const refund = await refundApprovalService.rejectRefund(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(refund);
  });

export const listRefundReasonsFn = createServerFn({ method: "GET" }).handler(
  async () => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundPolicyService } =
      await import("../services/refund-policy.service");
    let ctx;
    try {
      ctx = await requireAuthorizedRefundContext({
        requiredPermission: "refunds.request.create",
      });
    } catch {
      ctx = await requireAuthorizedRefundContext({
        requiredPermission: "refunds.request.view",
      });
    }
    const reasons = await refundPolicyService.listReasons(ctx.companyId, true);
    return serializeJsonSafe(
      reasons,
    ) as unknown as import("../types/refund.types").RefundReasonDTO[];
  },
);

export const searchEligibleInvoicesFn = createServerFn({ method: "GET" })
  .validator((data: { search?: string; limit?: number } | undefined) => ({
    search: data?.search,
    limit: data?.limit ?? 20,
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.create",
    });
    const invoices = await refundService.searchEligibleInvoices(
      ctx.actor,
      data.search,
      data.limit,
    );
    return serializeJsonSafe(invoices);
  });

export const getRefundFormOptionsFn = createServerFn({ method: "GET" })
  .validator((data: { productSearch?: string } | undefined) => ({
    productSearch: data?.productSearch,
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.create",
    });
    const options = await refundService.getRefundFormOptions(
      ctx.actor,
      data.productSearch,
    );
    return serializeJsonSafe(options);
  });

export const previewRefundEvaluationFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => PreviewRefundEvaluationSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.create",
      branchId: data.branchId,
    });
    const preview = await refundService.previewRefundEvaluation(
      ctx.actor,
      data,
    );
    return serializeJsonSafe(preview);
  });

export const listEligibleRefundApproversFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => EligibleApproversQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundAuthorizationService } =
      await import("../services/refund-authorization.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.request.create",
      branchId: data.branchId,
    });
    const approvers = await refundAuthorizationService.listEligibleApprovers(
      ctx.actor,
      {
        branchId: BigInt(data.branchId),
        totalAmount: data.totalAmount,
        refundType: data.refundType,
        isWithoutInvoice: data.isWithoutInvoice,
        hasPolicyOverride: data.hasPolicyOverride,
        approvalLevelsRequired: data.approvalLevelsRequired,
      },
    );
    return serializeJsonSafe(approvers);
  });

export const receiveRefundItemsFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: ReceiveRefundItemsSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundInspectionService } =
      await import("../services/refund-inspection.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.inventory.receive",
      warehouseId: data.payload.warehouseId,
    });
    const refund = await refundInspectionService.receiveItems(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(refund);
  });

export const inspectRefundItemsFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: InspectRefundItemsSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundInspectionService } =
      await import("../services/refund-inspection.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.inventory.inspect",
      warehouseId: data.payload.warehouseId,
    });
    const refund = await refundInspectionService.inspectItems(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(refund);
  });

export const recordRefundDispositionsFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: RecordDispositionsSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundInventoryService } =
      await import("../services/refund-inventory.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.inventory.dispose",
      warehouseId: data.payload.dispositions[0]?.warehouseId,
    });
    const refund = await refundInventoryService.recordDispositions(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(refund);
  });

export const processRefundPaymentFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: ProcessRefundPaymentSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundPaymentService } =
      await import("../services/refund-payment.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.payment.process",
    });
    const refund = await refundPaymentService.initiatePayment(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(refund);
  });

export const retryRefundPaymentFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: RetryRefundPaymentSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundPaymentService } =
      await import("../services/refund-payment.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.payment.retry",
    });
    const refund = await refundPaymentService.retryFailedPayment(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(refund);
  });

export const reconcileRefundPaymentFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: ReconcileRefundPaymentSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundPaymentService } =
      await import("../services/refund-payment.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.payment.reconcile",
    });
    const refund = await refundPaymentService.reconcilePayment(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(refund);
  });

export const executeExchangeRefundFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: ExecuteExchangeSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.payment.process",
    });
    const result = await refundService.executeExchangeRefund(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(result);
  });

export const reverseCompletedRefundFn = createServerFn({ method: "POST" })
  .validator((data: { refundId: string; payload: unknown }) => ({
    refundId: data.refundId,
    payload: ReverseCompletedRefundSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundService } = await import("../services/refund.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.exception.reverse_completed",
    });
    const refund = await refundService.performCompletedRefundReversal(
      ctx.actor,
      data.refundId,
      data.payload,
    );
    return serializeJsonSafe(refund);
  });

export const getRefundDashboardSummaryFn = createServerFn({ method: "GET" })
  .validator((data: unknown) =>
    RefundReportQuerySchema.partial().parse(data ?? {}),
  )
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundReportingService } =
      await import("../services/refund-reporting.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.reports.view",
      branchId: data.branchId,
    });
    const summary = await refundReportingService.getDashboardSummary(
      ctx.actor,
      data,
    );
    return serializeJsonSafe(summary);
  });

export const getRefundReportFn = createServerFn({ method: "GET" })
  .validator((data: unknown) => RefundReportQuerySchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundReportingService } =
      await import("../services/refund-reporting.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.reports.view",
      branchId: data.branchId,
      warehouseId: data.warehouseId,
    });
    const report = await refundReportingService.getReport(ctx.actor, data);
    return serializeJsonSafe(report);
  });

export const listRefundPoliciesFn = createServerFn({ method: "GET" }).handler(
  async () => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundPolicyService } =
      await import("../services/refund-policy.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.config.manage_policies",
    });
    const policies = await refundPolicyService.listPolicies(
      ctx.actor.companyId,
    );
    return serializeJsonSafe(
      policies,
    ) as unknown as import("../types/refund.types").RefundPolicyDTO[];
  },
);

export const upsertRefundReasonFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => UpsertRefundReasonSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundPolicyService } =
      await import("../services/refund-policy.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.config.manage_reasons",
    });
    const reason = await refundPolicyService.upsertReason(
      ctx.actor.companyId,
      data,
    );
    return serializeJsonSafe(reason);
  });

export const upsertRefundPolicyFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => UpsertRefundPolicySchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedRefundContext } =
      await import("../utils/refund-request-guard.server");
    const { refundPolicyService } =
      await import("../services/refund-policy.service");
    const ctx = await requireAuthorizedRefundContext({
      requiredPermission: "refunds.config.manage_policies",
    });
    const policy = await refundPolicyService.upsertPolicy(
      ctx.actor.companyId,
      ctx.actor.employeeId,
      data,
    );
    return serializeJsonSafe(
      policy,
    ) as unknown as import("../types/refund.types").RefundPolicyDTO;
  });
