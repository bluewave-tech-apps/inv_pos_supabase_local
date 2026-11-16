/**
 * Controlled 3-track state machine and immutable history recorder for Refund Management.
 * Manages RefundStatus, RefundPaymentStatus, and RefundInventoryStatus transitions.
 */

import type {
  Prisma,
  RefundInventoryStatus,
  RefundPaymentStatus,
  RefundStatus,
} from '@/generated/prisma/client'

export class RefundInvalidTransitionError extends Error {
  readonly code = 'INVALID_STATUS_TRANSITION'
  readonly track: 'workflow' | 'payment' | 'inventory'
  readonly from: string
  readonly to: string

  constructor(
    track: 'workflow' | 'payment' | 'inventory',
    from: string,
    to: string,
    message?: string,
  ) {
    super(message ?? `Invalid refund ${track} transition from ${from} to ${to}`)
    this.name = 'RefundInvalidTransitionError'
    this.track = track
    this.from = from
    this.to = to
  }
}

export const WORKFLOW_TRANSITIONS: Record<RefundStatus, readonly RefundStatus[]> = {
  DRAFT: ['REQUESTED', 'CANCELLED'],
  REQUESTED: ['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['RECEIVED', 'PROCESSING', 'COMPLETED', 'CANCELLED'],
  REJECTED: [],
  RECEIVED: ['INSPECTION_PENDING', 'INSPECTED', 'PROCESSING', 'CANCELLED'],
  INSPECTION_PENDING: ['INSPECTED', 'CANCELLED'],
  INSPECTED: ['PROCESSING', 'PARTIALLY_COMPLETED', 'COMPLETED', 'CANCELLED'],
  PROCESSING: ['PARTIALLY_COMPLETED', 'COMPLETED', 'CANCELLED'],
  PARTIALLY_COMPLETED: ['PROCESSING', 'COMPLETED', 'CANCELLED'],
  COMPLETED: ['CLOSED'],
  CANCELLED: [],
  CLOSED: [],
}

export const PAYMENT_TRANSITIONS: Record<RefundPaymentStatus, readonly RefundPaymentStatus[]> = {
  NOT_STARTED: ['PENDING', 'PROCESSING', 'CANCELLED'],
  PENDING: ['PROCESSING', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED', 'CANCELLED'],
  PROCESSING: ['PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED'],
  PARTIALLY_REFUNDED: ['PROCESSING', 'REFUNDED', 'FAILED'],
  REFUNDED: [],
  FAILED: ['PENDING', 'PROCESSING', 'CANCELLED'],
  CANCELLED: [],
}

export const INVENTORY_TRANSITIONS: Record<
  RefundInventoryStatus,
  readonly RefundInventoryStatus[]
> = {
  NOT_RECEIVED: ['RECEIVED', 'PROCESSED'],
  RECEIVED: ['INSPECTION_PENDING', 'DISPOSITION_PENDING', 'PARTIALLY_PROCESSED', 'PROCESSED'],
  INSPECTION_PENDING: ['DISPOSITION_PENDING', 'PROCESSED'],
  DISPOSITION_PENDING: ['PARTIALLY_PROCESSED', 'PROCESSED'],
  PARTIALLY_PROCESSED: ['PROCESSED'],
  PROCESSED: [],
}

export function canTransitionWorkflowStatus(from: RefundStatus, to: RefundStatus): boolean {
  if (from === to) return true
  return WORKFLOW_TRANSITIONS[from]?.includes(to) ?? false
}

export function canTransitionPaymentStatus(
  from: RefundPaymentStatus,
  to: RefundPaymentStatus,
): boolean {
  if (from === to) return true
  return PAYMENT_TRANSITIONS[from]?.includes(to) ?? false
}

export function canTransitionInventoryStatus(
  from: RefundInventoryStatus,
  to: RefundInventoryStatus,
): boolean {
  if (from === to) return true
  return INVENTORY_TRANSITIONS[from]?.includes(to) ?? false
}

export function assertWorkflowTransition(from: RefundStatus, to: RefundStatus): void {
  if (!canTransitionWorkflowStatus(from, to)) {
    throw new RefundInvalidTransitionError('workflow', from, to)
  }
}

export function assertPaymentTransition(
  from: RefundPaymentStatus,
  to: RefundPaymentStatus,
): void {
  if (!canTransitionPaymentStatus(from, to)) {
    throw new RefundInvalidTransitionError('payment', from, to)
  }
}

export function assertInventoryTransition(
  from: RefundInventoryStatus,
  to: RefundInventoryStatus,
): void {
  if (!canTransitionInventoryStatus(from, to)) {
    throw new RefundInvalidTransitionError('inventory', from, to)
  }
}

/**
 * Derives aggregate RefundStatus from the independent payment & inventory completion tracks.
 */
export function computeAggregateStatus(params: {
  currentStatus: RefundStatus
  paymentStatus: RefundPaymentStatus
  inventoryStatus: RefundInventoryStatus
  requiresPhysicalReturn: boolean
}): RefundStatus {
  const { currentStatus, paymentStatus, inventoryStatus, requiresPhysicalReturn } = params

  if (
    currentStatus === 'DRAFT' ||
    currentStatus === 'REQUESTED' ||
    currentStatus === 'PENDING_APPROVAL' ||
    currentStatus === 'REJECTED' ||
    currentStatus === 'CANCELLED' ||
    currentStatus === 'CLOSED'
  ) {
    return currentStatus
  }

  const inventoryDone = !requiresPhysicalReturn || inventoryStatus === 'PROCESSED'
  const paymentDone = paymentStatus === 'REFUNDED'

  if (inventoryDone && paymentDone) {
    return 'COMPLETED'
  }

  const hasSomeInventoryProgress =
    inventoryStatus === 'PARTIALLY_PROCESSED' ||
    inventoryStatus === 'PROCESSED' ||
    inventoryStatus === 'DISPOSITION_PENDING'
  const hasSomePaymentProgress =
    paymentStatus === 'PARTIALLY_REFUNDED' || paymentStatus === 'REFUNDED'

  if (hasSomeInventoryProgress || hasSomePaymentProgress) {
    return 'PARTIALLY_COMPLETED'
  }

  if (
    inventoryStatus === 'INSPECTION_PENDING' &&
    currentStatus !== 'PROCESSING'
  ) {
    return 'INSPECTION_PENDING'
  }

  if (paymentStatus === 'PROCESSING' || paymentStatus === 'FAILED') {
    return 'PROCESSING'
  }

  return currentStatus
}

export async function recordRefundStatusHistory(
  tx: Prisma.TransactionClient,
  input: {
    refundId: bigint
    previousStatus: RefundStatus | null
    newStatus: RefundStatus
    changedBy: bigint
    changeReason?: string | null
    metadata?: Prisma.InputJsonValue
  },
): Promise<void> {
  await tx.refundStatusHistory.create({
    data: {
      refundId: input.refundId,
      previousStatus: input.previousStatus,
      newStatus: input.newStatus,
      changedBy: input.changedBy,
      changeReason: input.changeReason ?? null,
      metadata: input.metadata,
    },
  })
}
