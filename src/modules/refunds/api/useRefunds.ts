import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  approveRefundFn,
  cancelRefundFn,
  createRefundFn,
  executeExchangeRefundFn,
  getEligibleInvoiceFn,
  getRefundDashboardSummaryFn,
  getRefundFn,
  getRefundFormOptionsFn,
  getRefundHistoryFn,
  getRefundReportFn,
  inspectRefundItemsFn,
  listEligibleRefundApproversFn,
  listRefundPoliciesFn,
  listRefundReasonsFn,
  listRefundsFn,
  previewRefundEvaluationFn,
  processRefundPaymentFn,
  receiveRefundItemsFn,
  reconcileRefundPaymentFn,
  recordRefundDispositionsFn,
  rejectRefundFn,
  retryRefundPaymentFn,
  reverseCompletedRefundFn,
  searchEligibleInvoicesFn,
  submitRefundFn,
  updateDraftRefundFn,
  upsertRefundPolicyFn,
  upsertRefundReasonFn,
} from './refunds.server'
import type {
  CancelRefundInput,
  CreateRefundRequestInput,
  EligibleApproversQueryInput,
  ExecuteExchangeInput,
  InspectRefundItemsInput,
  ListRefundsQuery,
  PreviewRefundEvaluationInput,
  ProcessRefundPaymentInput,
  ReceiveRefundItemsInput,
  ReconcileRefundPaymentInput,
  RecordDispositionsInput,
  RefundApprovalDecisionInput,
  RefundRejectInput,
  RefundReportQueryInput,
  RetryRefundPaymentInput,
  SubmitRefundInput,
  UpdateDraftRefundInput,
  UpsertRefundPolicyInput,
  UpsertRefundReasonInput,
} from '../schemas/refund.schema'

export const refundQueryKeys = {
  all: ['refunds'] as const,
  list: (filters: Partial<ListRefundsQuery>) => ['refunds', 'list', filters] as const,
  detail: (refundId: string) => ['refunds', 'detail', refundId] as const,
  history: (refundId: string) => ['refunds', 'history', refundId] as const,
  eligibleInvoice: (invoiceIdOrNumber: string) =>
    ['refunds', 'eligible-invoice', invoiceIdOrNumber] as const,
}

export function useRefundsList(filters: Partial<ListRefundsQuery> = {}) {
  return useQuery({
    queryKey: refundQueryKeys.list(filters),
    queryFn: () => listRefundsFn({ data: filters }),
  })
}

export function useRefundDetail(refundId: string) {
  return useQuery({
    queryKey: refundQueryKeys.detail(refundId),
    queryFn: () => getRefundFn({ data: { refundId } }),
    enabled: Boolean(refundId),
  })
}

export function useRefundHistory(refundId: string) {
  return useQuery({
    queryKey: refundQueryKeys.history(refundId),
    queryFn: () => getRefundHistoryFn({ data: { refundId } }),
    enabled: Boolean(refundId),
  })
}

export function useEligibleInvoiceLookup(invoiceIdOrNumber: string) {
  return useQuery({
    queryKey: refundQueryKeys.eligibleInvoice(invoiceIdOrNumber),
    queryFn: () => getEligibleInvoiceFn({ data: { invoiceIdOrNumber } }),
    enabled: invoiceIdOrNumber.trim().length > 0,
    retry: false,
  })
}

export function useCreateRefund() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateRefundRequestInput) => createRefundFn({ data: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
    },
  })
}

export function useUpdateDraftRefund(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpdateDraftRefundInput) =>
      updateDraftRefundFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
    },
  })
}

export function useSubmitRefund(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload?: SubmitRefundInput) => submitRefundFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
    },
  })
}

export function useCancelRefund(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: CancelRefundInput) =>
      cancelRefundFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
      void qc.invalidateQueries({ queryKey: ['pos-recent-returns'] })
      void qc.invalidateQueries({ queryKey: ['pos-return-detail'] })
    },
  })
}

export function useApproveRefund(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: RefundApprovalDecisionInput = {}) =>
      approveRefundFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
      void qc.invalidateQueries({ queryKey: ['pos-recent-returns'] })
      void qc.invalidateQueries({ queryKey: ['pos-return-detail'] })
    },
  })
}

export function useRejectRefund(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: RefundRejectInput) =>
      rejectRefundFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
      void qc.invalidateQueries({ queryKey: ['pos-recent-returns'] })
      void qc.invalidateQueries({ queryKey: ['pos-return-detail'] })
    },
  })
}

export function useRefundReasons() {
  return useQuery({
    queryKey: ['refunds', 'reasons'] as const,
    queryFn: () => listRefundReasonsFn(),
  })
}

export function useSearchEligibleInvoices(search: string, enabled = true) {
  return useQuery({
    queryKey: ['refunds', 'eligible-invoices-search', search] as const,
    queryFn: () => searchEligibleInvoicesFn({ data: { search, limit: 20 } }),
    enabled,
    staleTime: 1000 * 30,
  })
}

export function useRefundFormOptions(productSearch = '', enabled = true) {
  return useQuery({
    queryKey: ['refunds', 'form-options', productSearch] as const,
    queryFn: () => getRefundFormOptionsFn({ data: { productSearch } }),
    enabled,
    staleTime: 1000 * 60,
  })
}

export function usePreviewRefundEvaluation(
  payload: PreviewRefundEvaluationInput | null,
  enabled = true,
) {
  return useQuery({
    queryKey: ['refunds', 'preview-evaluation', payload] as const,
    queryFn: () => previewRefundEvaluationFn({ data: payload! }),
    enabled: Boolean(enabled && payload && payload.branchId),
    placeholderData: (prev) => prev,
    retry: false,
  })
}

export function useEligibleRefundApprovers(
  params: EligibleApproversQueryInput | null,
  enabled = true,
) {
  return useQuery({
    queryKey: ['refunds', 'eligible-approvers', params] as const,
    queryFn: () => listEligibleRefundApproversFn({ data: params! }),
    enabled: Boolean(enabled && params && params.branchId),
    staleTime: 1000 * 30,
  })
}

export function useReceiveRefundItems(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: ReceiveRefundItemsInput) =>
      receiveRefundItemsFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
      void qc.invalidateQueries({ queryKey: ['pos-recent-returns'] })
      void qc.invalidateQueries({ queryKey: ['pos-return-detail'] })
    },
  })
}

export function useInspectRefundItems(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: InspectRefundItemsInput) =>
      inspectRefundItemsFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
      void qc.invalidateQueries({ queryKey: ['pos-recent-returns'] })
      void qc.invalidateQueries({ queryKey: ['pos-return-detail'] })
    },
  })
}

export function useRecordRefundDispositions(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: RecordDispositionsInput) =>
      recordRefundDispositionsFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
      void qc.invalidateQueries({ queryKey: ['pos-recent-returns'] })
      void qc.invalidateQueries({ queryKey: ['pos-return-detail'] })
    },
  })
}

export function useProcessRefundPayment(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: ProcessRefundPaymentInput) =>
      processRefundPaymentFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
      void qc.invalidateQueries({ queryKey: ['pos-recent-returns'] })
      void qc.invalidateQueries({ queryKey: ['pos-return-detail'] })
    },
  })
}

export function useRetryRefundPayment(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: RetryRefundPaymentInput) =>
      retryRefundPaymentFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
      void qc.invalidateQueries({ queryKey: ['pos-recent-returns'] })
      void qc.invalidateQueries({ queryKey: ['pos-return-detail'] })
    },
  })
}

export function useReconcileRefundPayment(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: ReconcileRefundPaymentInput) =>
      reconcileRefundPaymentFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
    },
  })
}

export function useExecuteExchangeRefund(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: ExecuteExchangeInput) =>
      executeExchangeRefundFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
      void qc.invalidateQueries({ queryKey: ['pos-recent-returns'] })
      void qc.invalidateQueries({ queryKey: ['pos-return-detail'] })
    },
  })
}

export function useReverseCompletedRefund(refundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: { reason: string; idempotencyKey: string }) =>
      reverseCompletedRefundFn({ data: { refundId, payload } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: refundQueryKeys.detail(refundId) })
      void qc.invalidateQueries({ queryKey: refundQueryKeys.all })
      void qc.invalidateQueries({ queryKey: ['pos-recent-returns'] })
      void qc.invalidateQueries({ queryKey: ['pos-return-detail'] })
    },
  })
}

export function useRefundDashboardSummary(filters: Partial<RefundReportQueryInput> = {}) {
  return useQuery({
    queryKey: ['refunds', 'dashboard', filters] as const,
    queryFn: () => getRefundDashboardSummaryFn({ data: filters }),
  })
}

export function useRefundReport(query: RefundReportQueryInput) {
  return useQuery({
    queryKey: ['refunds', 'report', query] as const,
    queryFn: () => getRefundReportFn({ data: query }),
  })
}

export function useRefundPolicies() {
  return useQuery({
    queryKey: ['refunds', 'policies'] as const,
    queryFn: () => listRefundPoliciesFn(),
  })
}

export function useUpsertRefundReason() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpsertRefundReasonInput) => upsertRefundReasonFn({ data: payload }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['refunds', 'reasons'] })
    },
  })
}

export function useUpsertRefundPolicy() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpsertRefundPolicyInput) => upsertRefundPolicyFn({ data: payload }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['refunds', 'policies'] })
    },
  })
}
