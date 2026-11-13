/**
 * Contracts: POS Terminals, Warehouses, Devices, Printers, Payment Methods & Hierarchical Settings
 * Feature: 014-pos-management-module
 */

import { z } from 'zod'

export const PosTerminalTypeSchema = z.enum(['COUNTER', 'MOBILE', 'TABLET', 'SELF_SERVICE'])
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

export const CreatePosTerminalContractSchema = z.object({
  terminalCode: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(100),
  storeId: z.string().uuid(),
  defaultWarehouseId: z.string().min(1),
  allowedWarehouseIds: z.array(z.string().min(1)).optional().default([]),
  terminalType: PosTerminalTypeSchema.default('COUNTER'),
  salesChannel: z.string().trim().min(2).max(30).default('POS'),
  defaultPriceListId: z.string().optional().nullable(),
  defaultCurrencyId: z.number().int().positive().optional().nullable(),
  receiptTemplateId: z.string().optional().nullable(),
  allowCashSales: z.boolean().default(true),
  allowCardSales: z.boolean().default(true),
  allowReturns: z.boolean().default(true),
  allowDiscounts: z.boolean().default(true),
  allowOfflineSales: z.boolean().default(false),
  warehouseSelectionPolicy: PosWarehousePolicySchema.default('DEFAULT_ONLY'),
  inventoryAvailabilityPolicy: PosAvailabilityPolicySchema.default('BLOCK'),
  returnWarehousePolicy: PosReturnWarehousePolicySchema.default('DEFAULT_WAREHOUSE'),
  alternativeWarehousePolicy: PosWarehousePolicySchema.default('ALLOW_ALLOWED_LIST'),
  receiptHeader: z.string().max(1000).optional().nullable(),
  receiptFooter: z.string().max(1000).optional().nullable(),
  ipAddress: z.string().max(45).optional().nullable(),
})

export const UpdatePosTerminalContractSchema = CreatePosTerminalContractSchema.partial().extend({
  terminalId: z.string().uuid(),
})

export const TransitionPosTerminalStatusContractSchema = z.object({
  terminalId: z.string().uuid(),
  targetStatus: PosTerminalStatusSchema,
  reason: z.string().trim().min(3).max(500),
})

export const AssignTerminalWarehousesContractSchema = z.object({
  terminalId: z.string().uuid(),
  defaultWarehouseId: z.string().min(1),
  warehouses: z
    .array(
      z.object({
        warehouseId: z.string().min(1),
        isDefault: z.boolean().default(false),
        canSell: z.boolean().default(true),
        canReturn: z.boolean().default(true),
        priority: z.number().int().min(1).max(100).default(1),
      })
    )
    .min(1),
})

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

export const RegisterPosDeviceContractSchema = z.object({
  storeId: z.string().uuid(),
  posTerminalId: z.string().uuid().optional().nullable(),
  deviceCode: z.string().trim().min(2).max(50),
  deviceName: z.string().trim().min(2).max(150),
  deviceType: PosDeviceTypeSchema,
  serialNumber: z.string().trim().max(100).optional().nullable(),
  hardwareFingerprint: z.string().trim().max(150).optional().nullable(),
  ipAddress: z.string().trim().max(45).optional().nullable(),
  appVersion: z.string().trim().max(40).optional().nullable(),
})

export const PosSettingScopeSchema = z.enum(['COMPANY', 'BRANCH', 'STORE', 'TERMINAL'])
export const PosSettingGroupSchema = z.enum([
  'GENERAL',
  'CHECKOUT',
  'PAYMENT',
  'INVENTORY',
  'REGISTER',
  'RECEIPT',
  'OFFLINE',
])

export const UpsertPosSettingContractSchema = z.object({
  scopeType: PosSettingScopeSchema,
  branchId: z.string().optional().nullable(),
  storeId: z.string().uuid().optional().nullable(),
  posTerminalId: z.string().uuid().optional().nullable(),
  settingGroup: PosSettingGroupSchema,
  settingKey: z.string().trim().min(2).max(100),
  settingValue: z.unknown(),
})

export const ConfigureTerminalPaymentMethodContractSchema = z.object({
  terminalId: z.string().uuid(),
  paymentMethod: z.enum([
    'CASH',
    'CARD',
    'BANK_TRANSFER',
    'MOBILE_WALLET',
    'GIFT_CARD',
    'STORE_CREDIT',
    'OTHER',
  ]),
  isEnabled: z.boolean(),
  requiresReference: z.boolean().default(false),
  allowRefund: z.boolean().default(true),
  minAmount: z.string().optional().nullable(),
  maxAmount: z.string().optional().nullable(),
  gatewayProvider: z.string().max(60).optional().nullable(),
  displayOrder: z.number().int().min(0).max(100).default(1),
})

