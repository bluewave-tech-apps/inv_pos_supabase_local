/**
 * Payment Provider Adapter Registry for Refund Payouts (T052).
 * Always executed OUTSIDE database transactions so network latency or gateway
 * timeouts never hold PostgreSQL row locks.
 */

import type { PaymentMethod } from '@/generated/prisma/client'
import { getPosGiftCardAdapter } from '@/modules/pos/adapters/pos-gift-card.adapter'

export interface RefundGatewayRequest {
  companyId: string
  refundId: string
  refundPaymentId: string
  paymentMethod: PaymentMethod
  amount: string
  currencyId: number
  idempotencyKey: string
  externalReference?: string | null
  giftCardNumber?: string | null
  customerId?: string | null
  simulateFailure?: boolean
}

export interface RefundGatewayResult {
  success: boolean
  providerName: string
  providerReference: string | null
  errorCode: string | null
  errorMessage: string | null
  rawResponse: Record<string, unknown>
}

export interface RefundPaymentProviderAdapter {
  readonly providerName: string
  executeRefund(req: RefundGatewayRequest): Promise<RefundGatewayResult>
}

class InternalLedgerRefundAdapter implements RefundPaymentProviderAdapter {
  constructor(
    readonly providerName: string,
    private readonly prefix: string,
  ) {}

  async executeRefund(req: RefundGatewayRequest): Promise<RefundGatewayResult> {
    if (req.simulateFailure) {
      return {
        success: false,
        providerName: this.providerName,
        providerReference: null,
        errorCode: 'SIMULATED_GATEWAY_DECLINE',
        errorMessage: `Simulated failure from ${this.providerName}`,
        rawResponse: { simulated: true, idempotencyKey: req.idempotencyKey },
      }
    }

    if (req.paymentMethod === 'GIFT_CARD' && req.giftCardNumber) {
      const gcRes = await getPosGiftCardAdapter().refundCard({
        companyId: req.companyId,
        cardNumber: req.giftCardNumber,
        amount: req.amount,
        returnId: req.refundId,
        idempotencyKey: `RFD-GC-${req.idempotencyKey}`,
      })
      return {
        success: true,
        providerName: 'GIFT_CARD_LEDGER',
        providerReference:
          req.externalReference ?? `GC-RFD:${req.giftCardNumber}:BAL=${gcRes.newBalance}`,
        errorCode: null,
        errorMessage: null,
        rawResponse: { cardNumber: req.giftCardNumber, newBalance: gcRes.newBalance },
      }
    }

    return {
      success: true,
      providerName: this.providerName,
      providerReference:
        req.externalReference ?? `${this.prefix}-${req.refundPaymentId}-${Date.now()}`,
      errorCode: null,
      errorMessage: null,
      rawResponse: {
        method: req.paymentMethod,
        amount: req.amount,
        idempotencyKey: req.idempotencyKey,
      },
    }
  }
}

export class RefundPaymentProviderRegistry {
  private readonly adapters: Record<PaymentMethod, RefundPaymentProviderAdapter> = {
    CASH: new InternalLedgerRefundAdapter('POS_CASH_DRAWER', 'CASH'),
    CARD: new InternalLedgerRefundAdapter('CARD_ACQUIRER_GATEWAY', 'CARD'),
    MOBILE_WALLET: new InternalLedgerRefundAdapter('MOBILE_WALLET_GATEWAY', 'MWAL'),
    BANK_TRANSFER: new InternalLedgerRefundAdapter('BANK_ACH_TRANSFER', 'BANK'),
    STORE_CREDIT: new InternalLedgerRefundAdapter('CUSTOMER_STORE_CREDIT', 'SCRED'),
    GIFT_CARD: new InternalLedgerRefundAdapter('GIFT_CARD_LEDGER', 'GCARD'),
    OTHER: new InternalLedgerRefundAdapter('MANUAL_SETTLEMENT', 'OTH'),
  }

  getAdapter(method: PaymentMethod): RefundPaymentProviderAdapter {
    return this.adapters[method] ?? this.adapters.OTHER
  }

  async execute(req: RefundGatewayRequest): Promise<RefundGatewayResult> {
    return this.getAdapter(req.paymentMethod).executeRefund(req)
  }
}

export const refundPaymentProviderRegistry = new RefundPaymentProviderRegistry()
