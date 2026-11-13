/**
 * Unit & Integration Tests: Hardware Devices, Printers, Payment Methods & 4-Tier Hierarchical Settings
 * Feature: 014-pos-management-module (US6: T047)
 */

import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { posAuditService } from '@/modules/pos/services/pos-audit.service'
import { posDeviceService } from '@/modules/pos/services/pos-device.service'
import { posEmployeeService } from '@/modules/pos/services/pos-employee.service'
import { posSessionService } from '@/modules/pos/services/pos-session.service'
import { posSettingsService } from '@/modules/pos/services/pos-settings.service'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'

describe('US6: Hardware Devices, Printers, Payment Methods & Hierarchical POS Settings', () => {
  const suffix = Date.now().toString().slice(-6)

  let companyId: bigint
  let actorEmployeeId: bigint
  let cashierId: bigint
  let branch1Id: bigint
  let branch2Id: bigint
  let store1Id: string
  let store2Id: string
  let wh1Id: bigint
  let wh2Id: bigint
  let term1Id: string
  let term2Id: string

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id
    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow()
    const currency = await prisma.currency.findFirstOrThrow()
    const actor = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })
    actorEmployeeId = actor.id

    const [b1, b2] = await Promise.all([
      prisma.branch.create({
        data: {
          companyId,
          branchCode: `BR-D1-${suffix}`,
          name: `Device Branch 1 ${suffix}`,
          branchTypeId: branchType.id,
          isActive: true,
        },
      }),
      prisma.branch.create({
        data: {
          companyId,
          branchCode: `BR-D2-${suffix}`,
          name: `Device Branch 2 ${suffix}`,
          branchTypeId: branchType.id,
          isActive: true,
        },
      }),
    ])
    branch1Id = b1.id
    branch2Id = b2.id

    const [s1, s2, w1, w2] = await Promise.all([
      prisma.store.create({
        data: {
          branchId: branch1Id,
          storeCode: `STR-D1-${suffix}`,
          name: `Device Store 1 ${suffix}`,
          storeType: 'RETAIL',
          currencyId: currency.id,
          isActive: true,
        },
      }),
      prisma.store.create({
        data: {
          branchId: branch2Id,
          storeCode: `STR-D2-${suffix}`,
          name: `Device Store 2 ${suffix}`,
          storeType: 'RETAIL',
          currencyId: currency.id,
          isActive: true,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId: branch1Id,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-D1-${suffix}`,
          name: `Device WH 1 ${suffix}`,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId: branch2Id,
          warehouseTypeId: warehouseType.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH-D2-${suffix}`,
          name: `Device WH 2 ${suffix}`,
        },
      }),
    ])
    store1Id = s1.id
    store2Id = s2.id
    wh1Id = w1.id
    wh2Id = w2.id

    await prisma.storeWarehouse.createMany({
      data: [
        {
          storeId: store1Id,
          warehouseId: wh1Id,
          isDefaultSalesSource: true,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
        {
          storeId: store2Id,
          warehouseId: wh2Id,
          isDefaultSalesSource: true,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
      ],
    })

    const [t1, t2] = await Promise.all([
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `T-DEV1-${suffix}`,
          name: 'Hardware Terminal 1',
          storeId: store1Id,
          defaultWarehouseId: wh1Id.toString(),
        },
      }),
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId,
        initialStatus: 'ACTIVE',
        data: {
          terminalCode: `T-DEV2-${suffix}`,
          name: 'Hardware Terminal 2',
          storeId: store2Id,
          defaultWarehouseId: wh2Id.toString(),
        },
      }),
    ])
    term1Id = t1.id
    term2Id = t2.id

    const emp = await prisma.employee.create({
      data: {
        employeeNumber: `DEV-CSH-${suffix}`,
        firstName: 'Salma',
        lastName: 'Operator',
        email: `salma.dev.${suffix}@pos.test`,
        primaryBranchId: branch1Id,
        status: 'ACTIVE',
      },
    })
    cashierId = emp.id
    await posEmployeeService.assignEmployee({
      companyId,
      actorEmployeeId,
      data: { terminalId: term1Id, employeeId: cashierId.toString(), isPrimary: true },
    })
  })

  it('1. Registers hardware devices, blocks cross-store/duplicate fingerprints, tracks heartbeat, and blocks revoked devices from sessions', async () => {
    // Cross-store assignment rejected
    await expect(
      posDeviceService.registerDevice({
        companyId,
        actorEmployeeId,
        data: {
          storeId: store1Id,
          posTerminalId: term2Id,
          deviceCode: `BAD-XS-${suffix}`,
          deviceName: 'Wrong Store Reader',
          deviceType: 'CARD_READER',
        },
      })
    ).rejects.toThrow(/different store/i)

    // Register valid device
    const device = await posDeviceService.registerDevice({
      companyId,
      actorEmployeeId,
      data: {
        storeId: store1Id,
        posTerminalId: term1Id,
        deviceCode: `DEV-OK-${suffix}`,
        deviceName: 'Front Counter Terminal Hardware',
        deviceType: 'COUNTER_TERMINAL',
        serialNumber: `SN-${suffix}`,
        hardwareFingerprint: `FP-${suffix}`,
        ipAddress: '10.10.1.50',
        appVersion: '2.4.0',
      },
    })
    expect(device.status).toBe('ACTIVE')
    expect(device.posTerminalId).toBe(term1Id)

    // Duplicate hardware fingerprint blocked
    await expect(
      posDeviceService.registerDevice({
        companyId,
        actorEmployeeId,
        data: {
          storeId: store1Id,
          deviceCode: `DEV-DUP-${suffix}`,
          deviceName: 'Duplicate Fingerprint Hardware',
          deviceType: 'COUNTER_TERMINAL',
          hardwareFingerprint: `FP-${suffix}`,
        },
      })
    ).rejects.toThrow(/fingerprint/i)

    // Heartbeat updates metadata cleanly
    const beat = await posDeviceService.recordHeartbeat({
      companyId,
      deviceId: device.id,
      ipAddress: '10.10.1.55',
      appVersion: '2.4.1',
    })
    expect(beat.ipAddress).toBe('10.10.1.55')
    expect(beat.appVersion).toBe('2.4.1')
    expect(beat.lastSeenAt).toBeTruthy()

    // Active device check passes
    await expect(
      posDeviceService.assertDeviceActiveForTerminal({
        companyId,
        deviceId: device.id,
        terminalId: term1Id,
      })
    ).resolves.toMatchObject({ id: device.id })

    // Revocation without reason fails; with reason revokes immediately
    await expect(
      posDeviceService.updateDeviceStatus({
        companyId,
        actorEmployeeId,
        data: { deviceId: device.id, status: 'REVOKED' },
      })
    ).rejects.toThrow(/reason is required/i)

    const revoked = await posDeviceService.updateDeviceStatus({
      companyId,
      actorEmployeeId,
      data: {
        deviceId: device.id,
        status: 'REVOKED',
        revocationReason: 'Hardware lost at counter',
      },
    })
    expect(revoked.status).toBe('REVOKED')
    expect(revoked.revokedAt).toBeTruthy()

    // Revoked device cannot send heartbeats, cannot be reactivated, and blocks opening POS sessions
    await expect(
      posDeviceService.recordHeartbeat({ companyId, deviceId: device.id })
    ).rejects.toThrow(/revoked/i)

    await expect(
      posDeviceService.updateDeviceStatus({
        companyId,
        actorEmployeeId,
        data: { deviceId: device.id, status: 'ACTIVE' },
      })
    ).rejects.toThrow(/permanently revoked/i)

    await expect(
      posSessionService.openOperatingSession({
        companyId,
        actorEmployeeId: cashierId,
        data: {
          terminalId: term1Id,
          deviceId: device.id,
          openingFloat: '100.00',
        },
      })
    ).rejects.toThrow(/revoked or inactive/i)
  })

  it('2. Configures terminal printers with atomic single default switching and validates NETWORK printer IP', async () => {
    await expect(
      posDeviceService.configurePrinter({
        companyId,
        actorEmployeeId,
        data: {
          posTerminalId: term1Id,
          printerName: 'Network Without IP',
          connectionType: 'NETWORK',
          paperSize: 'THERMAL_80MM',
          isDefault: true,
        },
      })
    ).rejects.toThrow(/ip address is required/i)

    const p1 = await posDeviceService.configurePrinter({
      companyId,
      actorEmployeeId,
      data: {
        posTerminalId: term1Id,
        printerName: `Epson Thermal ${suffix}`,
        connectionType: 'USB',
        paperSize: 'THERMAL_80MM',
        isDefault: true,
        autoPrintReceipt: true,
      },
    })
    expect(p1.isDefault).toBe(true)

    const p2 = await posDeviceService.configurePrinter({
      companyId,
      actorEmployeeId,
      data: {
        posTerminalId: term1Id,
        printerName: `Brother A4 LAN ${suffix}`,
        connectionType: 'NETWORK',
        ipAddress: '192.168.1.90',
        port: 9100,
        paperSize: 'A4',
        isDefault: true,
        autoPrintReceipt: false,
      },
    })
    expect(p2.isDefault).toBe(true)

    const printers = await posDeviceService.listPrinters({ companyId, terminalId: term1Id })
    const p1Reloaded = printers.find((p) => p.id === p1.id)
    const p2Reloaded = printers.find((p) => p.id === p2.id)
    expect(p1Reloaded?.isDefault).toBe(false)
    expect(p2Reloaded?.isDefault).toBe(true)
  })

  it('3. Enforces terminal payment method min/max range rules and updates config cleanly', async () => {
    await expect(
      posSettingsService.configureTerminalPaymentMethod({
        companyId,
        actorEmployeeId,
        data: {
          posTerminalId: term1Id,
          paymentMethod: 'CARD',
          isEnabled: true,
          minAmount: '500.00',
          maxAmount: '100.00',
        },
      })
    ).rejects.toThrow(/minimum tender amount/i)

    const pm = await posSettingsService.configureTerminalPaymentMethod({
      companyId,
      actorEmployeeId,
      data: {
        posTerminalId: term1Id,
        paymentMethod: 'CARD',
        isEnabled: true,
        requiresReference: true,
        allowRefund: false,
        minAmount: '10.00',
        maxAmount: '25000.00',
        gatewayProvider: 'paymob-terminal',
        displayOrder: 2,
      },
    })
    expect(pm.requiresReference).toBe(true)
    expect(pm.allowRefund).toBe(false)
    expect(pm.minAmount).toBe(10)
    expect(pm.maxAmount).toBe(25000)

    const list = await posSettingsService.listTerminalPaymentMethods({ companyId, terminalId: term1Id })
    expect(list.some((m) => m.id === pm.id)).toBe(true)
  })

  it('4. Resolves 4-tier hierarchical POS settings (COMPANY -> BRANCH -> STORE -> TERMINAL), validates schemas, and writes audit logs', async () => {
    // Zod validation rejects out-of-range settings
    await expect(
      posSettingsService.upsertSetting({
        companyId,
        actorEmployeeId,
        data: {
          scopeType: 'TERMINAL',
          posTerminalId: term1Id,
          settingGroup: 'CHECKOUT',
          settingKey: 'max_cashier_discount_percent',
          settingValue: 150,
        },
      })
    ).rejects.toThrow()

    // Branch 1 vs Branch 2 override + Store 1 override + Terminal 1 override
    await posSettingsService.upsertSetting({
      companyId,
      actorEmployeeId,
      data: {
        scopeType: 'BRANCH',
        branchId: branch1Id.toString(),
        settingGroup: 'CHECKOUT',
        settingKey: 'max_cashier_discount_percent',
        settingValue: 12,
      },
    })

    await posSettingsService.upsertSetting({
      companyId,
      actorEmployeeId,
      data: {
        scopeType: 'STORE',
        storeId: store1Id,
        settingGroup: 'INVENTORY',
        settingKey: 'return_window_days',
        settingValue: 21,
      },
    })

    await posSettingsService.bulkUpsertSettings({
      companyId,
      actorEmployeeId,
      data: {
        scopeType: 'TERMINAL',
        posTerminalId: term1Id,
        settingGroup: 'RECEIPT',
        entries: [
          { settingKey: 'receipt_header', settingValue: `Flagship Counter ${suffix}` },
          { settingKey: 'default_paper_size', settingValue: 'THERMAL_58MM' },
        ],
      },
    })

    await posSettingsService.upsertSetting({
      companyId,
      actorEmployeeId,
      data: {
        scopeType: 'TERMINAL',
        posTerminalId: term1Id,
        settingGroup: 'CHECKOUT',
        settingKey: 'max_cashier_discount_percent',
        settingValue: 8,
      },
    })

    // Resolve Terminal 1: CHECKOUT.max_cashier_discount_percent should come from TERMINAL (8),
    // INVENTORY.return_window_days from STORE (21), RECEIPT.receipt_header from TERMINAL, OFFLINE from SYSTEM_DEFAULT/COMPANY
    const resolvedT1 = await posSettingsService.resolveEffectiveSettings({
      companyId,
      posTerminalId: term1Id,
    })
    expect(resolvedT1.values.CHECKOUT.max_cashier_discount_percent).toBe(8)
    expect(resolvedT1.entries['CHECKOUT.max_cashier_discount_percent'].sourceScope).toBe('TERMINAL')
    expect(resolvedT1.values.INVENTORY.return_window_days).toBe(21)
    expect(resolvedT1.entries['INVENTORY.return_window_days'].sourceScope).toBe('STORE')
    expect(resolvedT1.values.RECEIPT.receipt_header).toBe(`Flagship Counter ${suffix}`)
    expect(resolvedT1.values.RECEIPT.default_paper_size).toBe('THERMAL_58MM')

    // Store 1 (without terminal override) inherits BRANCH's max_cashier_discount_percent = 12
    const resolvedStore1 = await posSettingsService.resolveEffectiveSettings({
      companyId,
      storeId: store1Id,
    })
    expect(resolvedStore1.values.CHECKOUT.max_cashier_discount_percent).toBe(12)
    expect(resolvedStore1.entries['CHECKOUT.max_cashier_discount_percent'].sourceScope).toBe('BRANCH')

    // Terminal 2 (Branch 2) does NOT receive Branch 1's override
    const resolvedT2 = await posSettingsService.resolveEffectiveSettings({
      companyId,
      posTerminalId: term2Id,
    })
    expect(resolvedT2.values.CHECKOUT.max_cashier_discount_percent).not.toBe(8)
    expect(resolvedT2.values.INVENTORY.return_window_days).not.toBe(21)

    const audit = await posAuditService.queryLogs(companyId, { targetEntityType: 'POS_SETTINGS', limit: 20 })
    expect(audit.logs.length).toBeGreaterThanOrEqual(4)
  })
})

