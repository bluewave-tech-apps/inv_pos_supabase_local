import { z } from 'zod'

export const PosTerminalTypeSchema = z.enum([
  'COUNTER',
  'MOBILE',
  'TABLET',
  'SELF_SERVICE',
])

export const PosTerminalStatusSchema = z.enum([
  'DRAFT',
  'ACTIVE',
  'INACTIVE',
  'MAINTENANCE',
  'SUSPENDED',
  'DECOMMISSIONED',
])

export const PosWarehousePolicySchema = z.enum([
  'DEFAULT_ONLY',
  'ALLOW_ALLOWED_LIST',
  'REQUIRE_APPROVAL_NON_DEFAULT',
])

export const PosAvailabilityPolicySchema = z.enum([
  'BLOCK',
  'MANAGER_APPROVAL',
  'ALTERNATIVE_WAREHOUSE',
  'BACKORDER',
  'ALLOW_NEGATIVE',
])

export const PosReturnWarehousePolicySchema = z.enum([
  'DEFAULT_WAREHOUSE',
  'ORIGINAL_SALE_WAREHOUSE',
  'ANY_ALLOWED_WAREHOUSE',
  'QUARANTINE_WAREHOUSE',
])

export const PosDeviceTypeSchema = z.enum([
  'COUNTER_TERMINAL',
  'TABLET',
  'MOBILE_HANDHELD',
  'SELF_SERVICE_KIOSK',
  'BARCODE_SCANNER',
  'CARD_READER',
  'CUSTOMER_DISPLAY',
])

export const PosDeviceStatusSchema = z.enum([
  'REGISTERED',
  'ACTIVE',
  'INACTIVE',
  'MAINTENANCE',
  'REVOKED',
])

export const PosSettingScopeSchema = z.enum([
  'COMPANY',
  'BRANCH',
  'STORE',
  'TERMINAL',
])

export const PosSettingGroupSchema = z.enum([
  'GENERAL',
  'CHECKOUT',
  'PAYMENT',
  'INVENTORY',
  'REGISTER',
  'RECEIPT',
  'OFFLINE',
])

export const PosPaymentMethodEnumSchema = z.enum([
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'MOBILE_WALLET',
  'STORE_CREDIT',
  'GIFT_CARD',
  'OTHER',
])

export const CreatePosTerminalInputSchema = z.object({
  terminalCode: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(100),
  storeId: z.string().min(1),
  defaultWarehouseId: z.string().min(1),
  terminalType: PosTerminalTypeSchema.default('COUNTER'),
  warehouseSelectionPolicy: PosWarehousePolicySchema.default('DEFAULT_ONLY'),
  inventoryAvailabilityPolicy: PosAvailabilityPolicySchema.default('BLOCK'),
  returnWarehousePolicy: PosReturnWarehousePolicySchema.default('DEFAULT_WAREHOUSE'),
  alternativeWarehousePolicy: PosWarehousePolicySchema.default('ALLOW_ALLOWED_LIST'),
  defaultPriceListId: z.string().optional().nullable(),
  defaultCurrencyId: z.number().int().positive().optional().nullable(),
  receiptTemplateId: z.string().optional().nullable(),
  salesChannel: z.string().trim().max(30).default('POS'),
  salesChannelId: z.string().uuid().optional().nullable(),
  allowCashSales: z.boolean().default(true),
  allowCardSales: z.boolean().default(true),
  allowReturns: z.boolean().default(true),
  allowDiscounts: z.boolean().default(true),
  allowOfflineSales: z.boolean().default(false),
  receiptHeader: z.string().max(1000).optional().nullable(),
  receiptFooter: z.string().max(1000).optional().nullable(),
  ipAddress: z.string().max(45).optional().nullable(),
})

export const UpdatePosTerminalInputSchema = CreatePosTerminalInputSchema.partial().omit({
  storeId: true,
})

export const TerminalStatusTransitionSchema = z.object({
  terminalId: z.string().min(1),
  targetStatus: PosTerminalStatusSchema,
  reason: z.string().trim().max(500).optional().nullable(),
})

export const AssignTerminalWarehouseSchema = z.object({
  terminalId: z.string().min(1),
  warehouseId: z.string().min(1),
  isDefault: z.boolean().default(false),
  canSell: z.boolean().default(true),
  canReturn: z.boolean().default(true),
  priority: z.number().int().min(1).max(100).default(1),
})

export const SetTerminalWarehousesSchema = z.object({
  terminalId: z.string().min(1),
  warehouses: z
    .array(
      z.object({
        warehouseId: z.string().min(1),
        isDefault: z.boolean().default(false),
        canSell: z.boolean().default(true),
        canReturn: z.boolean().default(true),
        priority: z.number().int().min(1).max(100).default(1),
        isActive: z.boolean().default(true),
      })
    )
    .min(1),
})

export const RegisterPosDeviceSchema = z.object({
  storeId: z.string().min(1),
  posTerminalId: z.string().min(1).optional().nullable(),
  deviceCode: z.string().trim().min(2).max(50),
  deviceName: z.string().trim().min(2).max(150),
  deviceType: PosDeviceTypeSchema,
  serialNumber: z.string().trim().max(100).optional().nullable(),
  hardwareFingerprint: z.string().trim().max(150).optional().nullable(),
  ipAddress: z.string().trim().max(45).optional().nullable(),
  appVersion: z.string().trim().max(40).optional().nullable(),
})

export const UpdatePosDeviceStatusSchema = z.object({
  deviceId: z.string().uuid(),
  status: PosDeviceStatusSchema,
  revocationReason: z.string().trim().max(500).optional().nullable(),
})

export const ConfigureTerminalPrinterSchema = z.object({
  posTerminalId: z.string().min(1),
  posDeviceId: z.string().uuid().optional().nullable(),
  printerName: z.string().trim().min(2).max(100),
  connectionType: z.enum(['USB', 'NETWORK', 'BLUETOOTH', 'BROWSER']),
  ipAddress: z.string().trim().max(45).optional().nullable(),
  port: z.number().int().min(1).max(65535).optional().nullable(),
  paperSize: z.enum(['A4', 'A5', 'THERMAL_80MM', 'THERMAL_58MM']).default('THERMAL_80MM'),
  isDefault: z.boolean().default(true),
  autoPrintReceipt: z.boolean().default(true),
  isActive: z.boolean().default(true),
})

const PosJsonPrimitiveSchema = z.union([z.string(), z.number(), z.boolean(), z.null()])
const PosSettingValueSchema = z.union([
  PosJsonPrimitiveSchema,
  z.array(z.union([PosJsonPrimitiveSchema, z.record(z.string(), PosJsonPrimitiveSchema)])),
  z.record(
    z.string(),
    z.union([
      PosJsonPrimitiveSchema,
      z.array(PosJsonPrimitiveSchema),
      z.record(z.string(), PosJsonPrimitiveSchema),
    ])
  ),
])

export const UpsertPosSettingSchema = z.object({
  scopeType: PosSettingScopeSchema,
  branchId: z.string().optional().nullable(),
  storeId: z.string().uuid().optional().nullable(),
  posTerminalId: z.string().min(1).optional().nullable(),
  settingGroup: PosSettingGroupSchema,
  settingKey: z.string().trim().min(2).max(100),
  settingValue: PosSettingValueSchema,
})

export const BulkUpsertPosSettingsSchema = z.object({
  scopeType: PosSettingScopeSchema,
  branchId: z.string().optional().nullable(),
  storeId: z.string().uuid().optional().nullable(),
  posTerminalId: z.string().min(1).optional().nullable(),
  settingGroup: PosSettingGroupSchema,
  entries: z.array(
    z.object({
      settingKey: z.string().trim().min(2).max(100),
      settingValue: PosSettingValueSchema,
    })
  ),
})

export const ConfigureTerminalPaymentMethodSchema = z.object({
  posTerminalId: z.string().min(1),
  paymentMethod: PosPaymentMethodEnumSchema,
  isEnabled: z.boolean().default(true),
  requiresReference: z.boolean().default(false),
  allowRefund: z.boolean().default(true),
  minAmount: z.string().optional().nullable(),
  maxAmount: z.string().optional().nullable(),
  gatewayProvider: z.string().trim().max(60).optional().nullable(),
  gatewayConfig: z.record(z.unknown()).optional().nullable(),
  displayOrder: z.number().int().min(0).max(100).default(0),
})
