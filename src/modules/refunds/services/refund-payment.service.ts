/**
 * Financial Refund Payment Execution, Non-Blocking Outbox Execution,
 * Split Payments, Retry & Reconciliation Service (T053).
 *
 * Strictly follows non-blocking TX discipline:
 *   1. Short TX: Validate caps, insert PENDING `refund_payments`, emit `refund.payment_requested`, COMMIT.
 *   2. Outside TX: Claim payment, invoke external adapter via `refundPaymentProviderRegistry`.
 *   3. Short TX: Insert immutable `refund_payment_attempts`, post `PaymentTransaction` + `RefundTransaction` +
 *      `PosSessionCashMovement` (if CASH with open session), and reconcile totals.
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { DocumentSequenceService } from '@/modules/documents/services/document-sequence.service'
import type {
  ProcessRefundPaymentInput,
  ReconcileRefundPaymentInput,
  RetryRefundPaymentInput,
} from '../schemas/refund.schema'
import type { RefundRequestDTO } from '../types/refund.types'
import { refundPaymentProviderRegistry } from '../adapters/refund-payment-provider.adapter'
import {
  refundAuthorizationService,
  type RefundActorContext,
} from './refund-authorization.service'
import { recordRefundStatusHistory } from './refund-status.service'
import { syncLinkedSalesReturnInTx } from './refund-sales-return-sync.service'
import { RefundConflictError, RefundNotFoundError, refundService } from './refund.service'

export interface ExecutePaymentAttemptOptions {
  actorEmployeeId?: bigint
  simulateFailure?: boolean
  externalReference?: string | null
  giftCardNumber?: string | null
  posSessionId?: string | null
  registerSessionId?: string | null
}

export class RefundPaymentService {
  /**
   * Initiates one or more split refund payment lines.
   * Commits PENDING records + `refund.payment_requested` outbox rows BEFORE calling any external provider.
   */
  async initiatePayment(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: ProcessRefundPaymentInput,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId)
    const sequenceService = new DocumentSequenceService()

    const queuedPayments: Array<{
      paymentId: bigint
      outboxId: string
      simulateFailure?: boolean
      giftCardNumber?: string | null
      externalReference?: string | null
    }> = []

    await prisma.$transaction(async (tx) => {
      const request = await tx.refundRequest.findFirst({
        where: { id, companyId: actor.companyId },
        include: {
          payments: true,
          salesInvoice: true,
        },
      })

      if (!request) {
        throw new RefundNotFoundError(`Refund request ${refundId.toString()} not found`)
      }

      await refundAuthorizationService.assertBranchAccess(actor, request.branchId)
      await refundAuthorizationService.assertPermission(actor, 'refunds.payment.process', {
        branchId: request.branchId,
      })

      if (input.payments.length > 1) {
        await refundAuthorizationService.assertPermission(
          actor,
          'refunds.payment.split_refund',
          { branchId: request.branchId },
        )
      }

      const payableStatuses = [
        'APPROVED',
        'RECEIVED',
        'INSPECTION_PENDING',
        'INSPECTED',
        'PROCESSING',
        'PARTIALLY_COMPLETED',
      ]
      if (!payableStatuses.includes(request.status)) {
        throw new RefundConflictError(
          `Refund ${request.refundNumber} in status ${request.status} cannot accept payment payouts`,
        )
      }

      // Lock refund_payments for this refund to guard against concurrent split over-payment
      await tx.$queryRaw`
        SELECT id FROM public.refund_payments
        WHERE refund_id = ${id}
        FOR UPDATE
      `

      const existingPayments = await tx.refundPayment.findMany({ where: { refundId: id } })
      const approvedCap = new Decimal(
        Number(request.approvedAmount) > 0
          ? request.approvedAmount.toString()
          : request.totalAmount.toString(),
      )

      const committedSum = existingPayments
        .filter((p) => p.status !== 'FAILED' && p.status !== 'CANCELLED')
        .reduce((acc, p) => acc.plus(new Decimal(p.amount.toString())), new Decimal(0))

      let batchNewSum = new Decimal(0)
      const toCreate: ProcessRefundPaymentInput['payments'] = []

      for (const p of input.payments) {
        const existingByKey = await tx.refundPayment.findUnique({
          where: { idempotencyKey: p.idempotencyKey },
        })
        if (existingByKey) {
          if (existingByKey.refundId !== id) {
            throw new RefundConflictError(
              `Idempotency key ${p.idempotencyKey} already used on another refund`,
            )
          }
          continue
        }
        batchNewSum = batchNewSum.plus(new Decimal(p.amount))
        toCreate.push(p)
      }

      if (committedSum.plus(batchNewSum).gt(approvedCap.plus(new Decimal('0.01')))) {
        throw new RefundConflictError(
          `Requested payout total (${committedSum.plus(batchNewSum).toFixed(4)}) exceeds approved refund cap (${approvedCap.toFixed(4)})`,
        )
      }

      if (request.salesInvoice && !request.isWithoutInvoice) {
        const paidCap = new Decimal(request.salesInvoice.paidAmount.toString())
        if (committedSum.plus(batchNewSum).gt(paidCap.plus(new Decimal('0.01')))) {
          throw new RefundConflictError(
            `Total refunded (${committedSum.plus(batchNewSum).toFixed(4)}) exceeds invoice paid amount (${paidCap.toFixed(4)})`,
          )
        }
      }

      // Validate CASH register session upfront if supplied
      const hasCash = toCreate.some((p) => p.paymentMethod === 'CASH')
      if (hasCash && input.registerSessionId) {
        const regSes = await tx.posRegisterSession.findFirst({
          where: { id: BigInt(input.registerSessionId), companyId: actor.companyId },
          select: { status: true },
        })
        if (!regSes || regSes.status !== 'OPEN') {
          throw new RefundConflictError('Cash refund payout requires an OPEN register drawer session')
        }
      }

      if (toCreate.length > 0) {
        for (const p of toCreate) {
          if (p.paymentMethod === 'STORE_CREDIT') {
            await refundAuthorizationService.assertPermission(
              actor,
              'refunds.payment.issue_store_credit',
              { branchId: request.branchId },
            )
          } else if (p.paymentMethod === 'CASH') {
            await refundAuthorizationService.assertPermission(
              actor,
              'refunds.payment.cash',
              { branchId: request.branchId },
            )
          } else if (p.paymentMethod === 'CARD') {
            await refundAuthorizationService.assertPermission(
              actor,
              'refunds.payment.card',
              { branchId: request.branchId },
            )
          }

          const createdPay = await tx.refundPayment.create({
            data: {
              companyId: actor.companyId,
              refundId: id,
              originalPaymentId: p.originalPaymentId ? BigInt(p.originalPaymentId) : null,
              paymentMethodId: p.paymentMethodId ?? null,
              paymentMethod: p.paymentMethod,
              amount: new Decimal(p.amount).toFixed(4),
              currencyId: request.currencyId,
              status: 'PENDING',
              externalReference: p.externalReference ?? null,
              idempotencyKey: p.idempotencyKey,
              processedBy: actor.employeeId,
            },
          })

          const outboxRow = await tx.eventOutbox.create({
            data: {
              eventType: 'refund.payment_requested',
              aggregateType: 'RefundRequest',
              aggregateId: id.toString(),
              payload: {
                companyId: actor.companyId.toString(),
                branchId: request.branchId.toString(),
                refundId: id.toString(),
                refundNumber: request.refundNumber,
                refundType: request.refundType,
                refundSource: request.refundSource,
                status: 'PROCESSING',
                paymentStatus: 'PENDING',
                inventoryStatus: request.inventoryStatus,
                totalAmount: new Decimal(p.amount).toFixed(4),
                currencyId: request.currencyId,
                actorEmployeeId: actor.employeeId.toString(),
                refundPaymentId: createdPay.id.toString(),
                simulateFailure: Boolean(p.simulateFailure),
                externalReference: p.externalReference ?? null,
                giftCardNumber: p.giftCardNumber ?? null,
                posSessionId: input.posSessionId ?? request.cashSessionId?.toString() ?? null,
                registerSessionId:
                  input.registerSessionId ?? request.registerSessionId?.toString() ?? null,
              },
            },
          })

          queuedPayments.push({
            paymentId: createdPay.id,
            outboxId: outboxRow.id,
            simulateFailure: p.simulateFailure,
            giftCardNumber: p.giftCardNumber ?? null,
            externalReference: p.externalReference ?? null,
          })
        }

        const nextStatus =
          request.status === 'APPROVED' || request.status === 'INSPECTED' || request.status === 'RECEIVED'
            ? 'PROCESSING'
            : request.status

        await tx.refundRequest.update({
          where: { id },
          data: {
            status: nextStatus,
            paymentStatus:
              request.paymentStatus === 'NOT_STARTED' ? 'PENDING' : request.paymentStatus,
          },
        })

        await recordRefundStatusHistory(tx, {
          refundId: id,
          previousStatus: request.status,
          newStatus: nextStatus,
          changedBy: actor.employeeId,
          changeReason: `Initiated ${toCreate.length} refund payout line(s)`,
        })
      }

      void sequenceService
    })

    // Execute synchronously OUTSIDE the TX when requested (interactive flows)
    if (input.executeSynchronously !== false && queuedPayments.length > 0) {
      for (const qp of queuedPayments) {
        await this.executePaymentAttempt(qp.paymentId, {
          actorEmployeeId: actor.employeeId,
          simulateFailure: qp.simulateFailure,
          giftCardNumber: qp.giftCardNumber,
          externalReference: qp.externalReference,
          posSessionId: input.posSessionId ?? undefined,
          registerSessionId: input.registerSessionId ?? undefined,
        })
        await prisma.eventOutbox.update({
          where: { id: qp.outboxId },
          data: { status: 'PUBLISHED', publishedAt: new Date() },
        })
      }
    }

    return refundService.getRefundById(actor, id)
  }

  /**
   * Executes one attempt against the external payment adapter strictly OUTSIDE any open DB lock,
   * then records immutable RefundPaymentAttempt + PaymentTransaction + RefundTransaction + CashMovement.
   */
  async executePaymentAttempt(
    refundPaymentId: string | bigint,
    options: ExecutePaymentAttemptOptions = {},
  ): Promise<void> {
    const payId = BigInt(refundPaymentId)
    const sequenceService = new DocumentSequenceService()

    // 1. Short TX to claim payment record (PENDING/FAILED -> PROCESSING)
    const claimed = await prisma.$transaction(async (tx) => {
      const updated = await tx.$queryRaw<Array<{ id: bigint }>>`
        UPDATE public.refund_payments
        SET status = 'PROCESSING'::"RefundPaymentStatus", updated_at = NOW()
        WHERE id = ${payId}
          AND status IN ('PENDING'::"RefundPaymentStatus", 'FAILED'::"RefundPaymentStatus")
        RETURNING id
      `
      if (updated.length === 0) return null

      return tx.refundPayment.findUniqueOrThrow({
        where: { id: payId },
        include: {
          refund: true,
          attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 },
        },
      })
    })

    if (!claimed) return

    const attemptNumber = (claimed.attempts[0]?.attemptNumber ?? 0) + 1

    // 2. Invoke payment provider adapter OUTSIDE any database transaction
    const gatewayResult = await refundPaymentProviderRegistry.execute({
      companyId: claimed.companyId.toString(),
      refundId: claimed.refundId.toString(),
      refundPaymentId: claimed.id.toString(),
      paymentMethod: claimed.paymentMethod,
      amount: claimed.amount.toString(),
      currencyId: claimed.currencyId,
      idempotencyKey: `${claimed.idempotencyKey}-att-${attemptNumber}`,
      externalReference: options.externalReference ?? claimed.externalReference,
      giftCardNumber: options.giftCardNumber ?? null,
      customerId: claimed.refund.customerId?.toString() ?? null,
      simulateFailure: options.simulateFailure,
    })

    // 3. Short TX to commit immutable attempt log and accounting records
    await prisma.$transaction(async (tx) => {
      const reqLatest = await tx.refundRequest.findUniqueOrThrow({
        where: { id: claimed.refundId },
      })

      await tx.refundPaymentAttempt.create({
        data: {
          refundPaymentId: claimed.id,
          attemptNumber,
          status: gatewayResult.success ? 'SUCCEEDED' : 'FAILED',
          providerName: gatewayResult.providerName,
          providerReference: gatewayResult.providerReference,
          errorCode: gatewayResult.errorCode,
          errorMessage: gatewayResult.errorMessage,
          requestMetadata: {
            paymentMethod: claimed.paymentMethod,
            amount: claimed.amount.toString(),
            idempotencyKey: claimed.idempotencyKey,
          },
          responseMetadata: gatewayResult.rawResponse as Prisma.InputJsonValue,
          attemptedBy: options.actorEmployeeId ?? claimed.processedBy,
          attemptedAt: new Date(),
        },
      })

      if (!gatewayResult.success) {
        await tx.refundPayment.update({
          where: { id: claimed.id },
          data: { status: 'FAILED' },
        })

        const anySettled = await tx.refundPayment.count({
          where: { refundId: claimed.refundId, status: 'REFUNDED' },
        })

        await tx.refundRequest.update({
          where: { id: claimed.refundId },
          data: {
            paymentStatus: anySettled > 0 ? 'PARTIALLY_REFUNDED' : 'FAILED',
          },
        })

        await tx.eventOutbox.create({
          data: {
            eventType: 'refund.payment_failed',
            aggregateType: 'RefundRequest',
            aggregateId: claimed.refundId.toString(),
            payload: {
              companyId: claimed.companyId.toString(),
              branchId: reqLatest.branchId.toString(),
              refundId: claimed.refundId.toString(),
              refundNumber: reqLatest.refundNumber,
              refundType: reqLatest.refundType,
              refundSource: reqLatest.refundSource,
              status: reqLatest.status,
              paymentStatus: 'FAILED',
              inventoryStatus: reqLatest.inventoryStatus,
              totalAmount: claimed.amount.toString(),
              currencyId: claimed.currencyId,
              actorEmployeeId: (options.actorEmployeeId ?? claimed.processedBy).toString(),
              refundPaymentId: claimed.id.toString(),
              errorMessage: gatewayResult.errorMessage,
            },
          },
        })
        return
      }

      // Gateway SUCCEEDED -> create PaymentTransaction + RefundTransaction + optional POS CashMovement
      const actorEmpId = options.actorEmployeeId ?? claimed.processedBy
      const payNumber = await sequenceService.nextNumber(
        {
          companyId: claimed.companyId,
          branchId: reqLatest.branchId,
          documentType: 'PAYMENT',
        },
        tx,
      )

      const posSessionId = options.posSessionId
        ? BigInt(options.posSessionId)
        : reqLatest.cashSessionId
      const registerSessionId = options.registerSessionId
        ? BigInt(options.registerSessionId)
        : reqLatest.registerSessionId

      const payTx = await tx.paymentTransaction.create({
        data: {
          companyId: claimed.companyId,
          branchId: reqLatest.branchId,
          paymentNumber: payNumber,
          paymentType: 'CUSTOMER_REFUND',
          paymentMethod: claimed.paymentMethod,
          salesChannelId: reqLatest.salesChannelId,
          customerId: reqLatest.customerId,
          posSessionId,
          amount: claimed.amount,
          currencyId: claimed.currencyId,
          exchangeRate: reqLatest.exchangeRate,
          paymentReference: gatewayResult.providerReference,
          status: 'COMPLETED',
          idempotencyKey: `PTX-RFD-${claimed.idempotencyKey}`,
          reversedPaymentId: claimed.originalPaymentId,
          receivedByEmployeeId: actorEmpId,
        },
      })

      const refTx = await tx.refundTransaction.create({
        data: {
          companyId: claimed.companyId,
          paymentTransactionId: payTx.id,
          salesReturnId: reqLatest.salesReturnId,
          refundReason: reqLatest.notes ?? `Refund ${reqLatest.refundNumber}`,
          approvedByEmployeeId: reqLatest.approvedBy ?? actorEmpId,
        },
      })

      let cashMovementId: bigint | null = null
      if (claimed.paymentMethod === 'CASH' && registerSessionId) {
        const regSes = await tx.posRegisterSession.findUnique({
          where: { id: registerSessionId },
        })
        if (regSes && regSes.status === 'OPEN') {
          const amtDec = new Decimal(claimed.amount.toString())
          await tx.posRegisterSession.update({
            where: { id: regSes.id },
            data: {
              cashRefundsTotal: new Decimal(regSes.cashRefundsTotal.toString()).plus(amtDec).toFixed(4),
              expectedCash: new Decimal(regSes.expectedCash.toString()).minus(amtDec).toFixed(4),
            },
          })
          const cashMov = await tx.posSessionCashMovement.create({
            data: {
              posSessionId,
              registerSessionId: regSes.id,
              movementType: 'CASH_REFUND',
              amount: amtDec.toFixed(4),
              reason: `Refund payout ${reqLatest.refundNumber}`,
              performedByEmployeeId: actorEmpId,
              authorizedByEmployeeId: reqLatest.approvedBy ?? actorEmpId,
              referenceType: 'REFUND_REQUEST',
              referenceId: reqLatest.id.toString(),
            },
          })
          cashMovementId = cashMov.id
        }
      }

      await tx.refundPayment.update({
        where: { id: claimed.id },
        data: {
          status: 'REFUNDED',
          externalReference: gatewayResult.providerReference ?? claimed.externalReference,
          paymentTransactionId: payTx.id,
          refundTransactionId: refTx.id,
          cashMovementId,
          processedAt: new Date(),
        },
      })

      // Recalculate total settled refund payments for parent RefundRequest
      const allPayments = await tx.refundPayment.findMany({
        where: { refundId: claimed.refundId },
      })
      const settledTotal = allPayments
        .filter((p) => p.status === 'REFUNDED')
        .reduce((acc, p) => acc.plus(new Decimal(p.amount.toString())), new Decimal(0))

      const targetCap = new Decimal(
        Number(reqLatest.approvedAmount) > 0
          ? reqLatest.approvedAmount.toString()
          : reqLatest.totalAmount.toString(),
      )
      const isFullyPaid = settledTotal.gte(targetCap.minus(new Decimal('0.01')))
      const nextPaymentStatus = isFullyPaid ? 'REFUNDED' : 'PARTIALLY_REFUNDED'
      const inventoryDone =
        !reqLatest.requiresPhysicalReturn || reqLatest.inventoryStatus === 'PROCESSED'
      const nextWorkflowStatus =
        isFullyPaid && inventoryDone
          ? 'COMPLETED'
          : isFullyPaid
            ? reqLatest.status === 'APPROVED' || reqLatest.status === 'INSPECTED'
              ? 'PROCESSING'
              : reqLatest.status
            : 'PARTIALLY_COMPLETED'

      await tx.refundRequest.update({
        where: { id: claimed.refundId },
        data: {
          refundedAmount: settledTotal.toFixed(4),
          paymentStatus: nextPaymentStatus,
          status: nextWorkflowStatus,
          ...(nextWorkflowStatus === 'COMPLETED' ? { completedAt: new Date() } : {}),
        },
      })

      await recordRefundStatusHistory(tx, {
        refundId: claimed.refundId,
        previousStatus: reqLatest.status,
        newStatus: nextWorkflowStatus,
        changedBy: actorEmpId,
        changeReason: `Payment ${payNumber} settled (${claimed.paymentMethod} ${claimed.amount.toString()})`,
      })

      await syncLinkedSalesReturnInTx(tx, {
        refundId: claimed.refundId,
        actorEmployeeId: actorEmpId,
        reason: `Payment ${payNumber} settled`,
      })

      await tx.eventOutbox.create({
        data: {
          eventType:
            nextWorkflowStatus === 'COMPLETED' ? 'refund.completed' : 'refund.payment_completed',
          aggregateType: 'RefundRequest',
          aggregateId: claimed.refundId.toString(),
          payload: {
            companyId: claimed.companyId.toString(),
            branchId: reqLatest.branchId.toString(),
            refundId: claimed.refundId.toString(),
            refundNumber: reqLatest.refundNumber,
            refundType: reqLatest.refundType,
            refundSource: reqLatest.refundSource,
            status: nextWorkflowStatus,
            paymentStatus: nextPaymentStatus,
            inventoryStatus: reqLatest.inventoryStatus,
            totalAmount: settledTotal.toFixed(4),
            currencyId: claimed.currencyId,
            actorEmployeeId: actorEmpId.toString(),
            paymentTransactionId: payTx.id.toString(),
          },
        },
      })
    })
  }

  /**
   * Retries a FAILED refund payout preserving all previous attempts cleanly.
   */
  async retryFailedPayment(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: RetryRefundPaymentInput,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId)
    const payId = BigInt(input.refundPaymentId)

    const payment = await prisma.refundPayment.findFirst({
      where: { id: payId, refundId: id, companyId: actor.companyId },
      include: { refund: true },
    })

    if (!payment) {
      throw new RefundNotFoundError(`Refund payment ${input.refundPaymentId} not found`)
    }

    await refundAuthorizationService.assertBranchAccess(actor, payment.refund.branchId)
    await refundAuthorizationService.assertPermission(actor, 'refunds.payment.retry', {
      branchId: payment.refund.branchId,
    })

    if (payment.status !== 'FAILED') {
      throw new RefundConflictError(
        `Refund payment ${payment.id.toString()} is in status ${payment.status}; only FAILED payments can be retried`,
      )
    }

    await this.executePaymentAttempt(payment.id, {
      actorEmployeeId: actor.employeeId,
      simulateFailure: input.simulateFailure,
      externalReference: input.externalReference,
    })

    return refundService.getRefundById(actor, id)
  }

  /**
   * Marks a settled RefundPayment as reconciled against bank/gateway statement.
   */
  async reconcilePayment(
    actor: RefundActorContext,
    refundId: string | bigint,
    input: ReconcileRefundPaymentInput,
  ): Promise<RefundRequestDTO> {
    const id = BigInt(refundId)
    const payId = BigInt(input.refundPaymentId)

    await prisma.$transaction(async (tx) => {
      const payment = await tx.refundPayment.findFirst({
        where: { id: payId, refundId: id, companyId: actor.companyId },
        include: { refund: true },
      })

      if (!payment) {
        throw new RefundNotFoundError(`Refund payment ${input.refundPaymentId} not found`)
      }

      await refundAuthorizationService.assertBranchAccess(actor, payment.refund.branchId)
      await refundAuthorizationService.assertPermission(actor, 'refunds.payment.reconcile', {
        branchId: payment.refund.branchId,
      })

      if (payment.status !== 'REFUNDED') {
        throw new RefundConflictError(
          `Only settled REFUNDED payments can be reconciled (current status: ${payment.status})`,
        )
      }

      await tx.refundPayment.update({
        where: { id: payId },
        data: {
          isReconciled: true,
          externalReference: input.externalReference,
          reconciledBy: actor.employeeId,
          reconciledAt: new Date(),
        },
      })

      await tx.securityAuditLog.create({
        data: {
          actorAuthId: actor.authUserId ?? null,
          actorEmployeeId: actor.employeeId,
          eventType: 'REFUND_PAYMENT_RECONCILED',
          targetEntityType: 'RefundPayment',
          targetEntityId: payId.toString(),
          newValues: {
            refundId: id.toString(),
            externalReference: input.externalReference,
          },
        },
      })
    })

    return refundService.getRefundById(actor, id)
  }
}

export const refundPaymentService = new RefundPaymentService()
