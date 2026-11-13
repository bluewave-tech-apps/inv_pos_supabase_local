/**
 * Validation schemas: External Integrations, Encrypted Secrets, Mappings,
 * Order Imports, Outbox Hooks & Analytics
 * Synchronized 1:1 with specs/015-sales-channels-management/contracts/sales-channels-integrations-orders.contract.ts
 */

import { z } from 'zod'

export const IntegrationConnectionStatusSchema = z.enum([
  'DISCONNECTED',
  'CONNECTED',
  'ERROR',
  'EXPIRED',
  'DISABLED',
])

export const SyncJobTypeSchema = z.enum([
  'CATALOG_PUSH',
  'PRICE_PUSH',
  'INVENTORY_PUSH',
  'ORDER_IMPORT',
  'WEBHOOK_ORDER',
  'CONNECTION_TEST',
])

export const MappingEntityTypeSchema = z.enum(['PRODUCT', 'VARIANT', 'ORDER'])

export const UpsertIntegrationContractSchema = z.object({
  channelId: z.string().uuid(),
  provider: z.string().trim().min(2).max(60),
  externalAccountId: z.string().trim().min(1).max(150),
  externalStoreId: z.string().trim().max(150).optional().nullable(),
  syncSettings: z.record(z.unknown()).default({}),
  /**
   * Write-only sensitive credentials; encrypted at rest (AES-256-GCM) and never returned in responses.
   * Partial update semantics: omitted `credentials` or omitted individual fields preserve existing stored secrets.
   * To remove specific credential fields explicitly, pass field names in `clearCredentialFields`.
   */
  credentials: z
    .object({
      apiKey: z.string().min(1).optional(),
      apiSecret: z.string().min(1).optional(),
      accessToken: z.string().min(1).optional(),
      refreshToken: z.string().min(1).optional(),
      webhookSecret: z.string().min(1).optional(),
      extra: z.record(z.string()).optional(),
    })
    .optional(),
  clearCredentialFields: z
    .array(z.enum(['apiKey', 'apiSecret', 'accessToken', 'refreshToken', 'webhookSecret', 'extra']))
    .optional(),
})

export const WebhookOrderHeadersContractSchema = z.object({
  'x-webhook-signature': z.string().trim().min(16).max(256),
  'x-webhook-timestamp': z.string().trim().min(1).max(64),
  'x-idempotency-key': z.string().trim().min(1).max(150).optional(),
})

export const MaskedIntegrationDtoSchema = z.object({
  id: z.string().uuid(),
  salesChannelId: z.string().uuid(),
  provider: z.string(),
  externalAccountId: z.string(),
  externalStoreId: z.string().nullable(),
  connectionStatus: IntegrationConnectionStatusSchema,
  lastSyncAt: z.string().datetime().nullable(),
  lastSyncStatus: z.enum(['IDLE', 'RUNNING', 'SUCCESS', 'PARTIAL_FAILURE', 'FAILED']),
  hasCredentials: z.boolean(),
  /** Masked as `••••` + last 4 chars only when source secret length >= 8; null otherwise. */
  keyHint: z.string().nullable(),
  encryptionKeyVersion: z.number().int().positive(),
})

export const TriggerIntegrationSyncContractSchema = z.object({
  channelId: z.string().uuid(),
  integrationId: z.string().uuid(),
  jobType: SyncJobTypeSchema,
  entityIds: z.array(z.string()).optional(),
  retryLogId: z.string().uuid().optional(),
})

export const UpsertExternalMappingContractSchema = z.object({
  channelId: z.string().uuid(),
  entityType: MappingEntityTypeSchema,
  internalEntityId: z.string().min(1),
  externalEntityId: z.string().trim().min(1).max(150),
  externalReference: z.string().trim().max(200).optional().nullable(),
})

export const ImportExternalOrderContractSchema = z.object({
  channelId: z.string().uuid(),
  integrationId: z.string().uuid().optional(),
  externalOrderId: z.string().trim().min(1).max(150),
  externalOrderNumber: z.string().trim().max(150).optional().nullable(),
  orderPlacedAt: z.string().datetime(),
  currencyCode: z.string().trim().min(3).max(10),
  customer: z
    .object({
      existingCustomerId: z.string().optional(),
      externalCustomerRef: z.string().optional(),
      email: z.string().email().optional(),
      phone: z.string().optional(),
      name: z.string().min(1).optional(),
      shippingAddress: z
        .object({
          countryId: z.number().int().positive(),
          regionId: z.string().optional().nullable(),
          cityName: z.string().max(100),
          district: z.string().max(100).optional().nullable(),
          street: z.string().max(200),
          postalCode: z.string().max(20).optional().nullable(),
          recipientName: z.string().max(120),
          recipientPhone: z.string().max(30),
        })
        .optional(),
    })
    .optional()
    .nullable(),
  paymentStatus: z.enum(['UNPAID', 'AUTHORIZED', 'PAID']).default('UNPAID'),
  /** Canonical PaymentMethod id (Q2 Option A); resolved together with paymentMethodCode against enabled sales_channel_payment_methods. */
  paymentMethodId: z.string().uuid().optional(),
  paymentMethodCode: z.string().trim().min(2).max(50).optional(),
  deliveryMethodCode: z.string().trim().max(50).optional().nullable(),
  lines: z
    .array(
      z.object({
        externalSku: z.string().trim().min(1).max(150),
        externalProductId: z.string().optional().nullable(),
        quantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
        externalUnitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/),
        discountAmount: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0'),
      })
    )
    .min(1)
    .max(500),
})

export const ChannelReportsQueryContractSchema = z.object({
  channelIds: z.array(z.string().uuid()).optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  fromDate: z.string().datetime(),
  toDate: z.string().datetime(),
  groupBy: z.enum(['CHANNEL', 'DAY', 'PRODUCT', 'BRANCH', 'WAREHOUSE']).default('CHANNEL'),
  exportFormat: z.enum(['JSON', 'CSV', 'XLSX', 'PDF']).default('JSON'),
})

export const OrderReadyForShipmentOutboxPayloadSchema = z.object({
  companyId: z.string().min(1),
  salesOrderId: z.string(),
  orderNumber: z.string(),
  salesChannelId: z.string().uuid(),
  salesChannelCode: z.string(),
  branchId: z.string(),
  warehouseId: z.string().nullable(),
  /** Reference ID only — no raw customer address, phone, email, or credential PII is placed in EventOutbox payloads. */
  shippingAddressId: z.string().nullable(),
  deliveryMethodCode: z.string().nullable(),
  triggeredStage: z.string(),
  triggeredAt: z.string().datetime(),
})

export type UpsertIntegrationInput = z.infer<typeof UpsertIntegrationContractSchema>
export type WebhookOrderHeadersInput = z.infer<typeof WebhookOrderHeadersContractSchema>
export type TriggerIntegrationSyncInput = z.infer<typeof TriggerIntegrationSyncContractSchema>
export type UpsertExternalMappingInput = z.infer<typeof UpsertExternalMappingContractSchema>
export type ImportExternalOrderInput = z.infer<typeof ImportExternalOrderContractSchema>
export type ChannelReportsQueryInput = z.infer<typeof ChannelReportsQueryContractSchema>
export type OrderReadyForShipmentOutboxPayload = z.infer<
  typeof OrderReadyForShipmentOutboxPayloadSchema
>

