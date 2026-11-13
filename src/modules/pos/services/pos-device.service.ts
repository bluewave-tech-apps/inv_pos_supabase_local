/**
 * POS Device & Terminal Printer Lifecycle Service
 * Feature: 014-pos-management-module (US6: T048)
 */

import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  ConfigureTerminalPrinterSchema,
  RegisterPosDeviceSchema,
  UpdatePosDeviceStatusSchema,
} from '../schemas/pos-terminals.schema'
import type {
  PosDeviceDto,
  PosDeviceStatus,
  PosDeviceType,
  PosTerminalPrinterDto,
} from '../types/pos.types'
import { posAuditService } from './pos-audit.service'

export class PosDeviceService {
  /**
   * Registers a physical POS hardware device (counter, tablet, scanner, reader, kiosk)
   * bound to a store and optional terminal within the same store.
   */
  async registerDevice(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    authUserId?: string | null
    data: unknown
  }): Promise<PosDeviceDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId =
      params.actorEmployeeId !== undefined && params.actorEmployeeId !== null
        ? BigInt(String(params.actorEmployeeId))
        : null
    const validated = RegisterPosDeviceSchema.parse(params.data)
    const normalizedCode = validated.deviceCode.toUpperCase()

    const existing = await prisma.posDevice.findUnique({
      where: {
        companyId_deviceCode: {
          companyId,
          deviceCode: normalizedCode,
        },
      },
      select: { id: true },
    })
    if (existing) {
      throw new Error(`POS device code ${normalizedCode} already exists in this company.`)
    }

    if (validated.hardwareFingerprint) {
      const fpConflict = await prisma.posDevice.findFirst({
        where: {
          companyId,
          hardwareFingerprint: validated.hardwareFingerprint,
          revokedAt: null,
          status: { not: 'REVOKED' },
        },
        select: { id: true, deviceCode: true },
      })
      if (fpConflict) {
        throw new Error(
          `Hardware fingerprint is already registered to active device ${fpConflict.deviceCode}.`
        )
      }
    }

    const store = await prisma.store.findFirst({
      where: { id: validated.storeId, branch: { companyId } },
      select: { id: true, branchId: true, name: true },
    })
    if (!store) {
      throw new Error(`Store #${validated.storeId} not found in company.`)
    }

    if (validated.posTerminalId) {
      const terminal = await prisma.posTerminal.findFirst({
        where: {
          id: validated.posTerminalId,
          companyId,
          deletedAt: null,
        },
        select: { id: true, storeId: true, terminalCode: true },
      })
      if (!terminal) {
        throw new Error(`POS Terminal #${validated.posTerminalId} not found.`)
      }
      if (terminal.storeId !== store.id) {
        throw new Error(
          `Cross-store device assignment blocked: terminal ${terminal.terminalCode} belongs to a different store.`
        )
      }
    }

    const now = new Date()
    const created = await prisma.$transaction(async (tx) => {
      const device = await tx.posDevice.create({
        data: {
          companyId,
          branchId: store.branchId,
          storeId: store.id,
          posTerminalId: validated.posTerminalId ?? null,
          deviceCode: normalizedCode,
          deviceName: validated.deviceName,
          deviceType: validated.deviceType,
          serialNumber: validated.serialNumber ?? null,
          hardwareFingerprint: validated.hardwareFingerprint ?? null,
          ipAddress: validated.ipAddress ?? null,
          appVersion: validated.appVersion ?? null,
          status: 'ACTIVE',
          lastSeenAt: now,
          registeredByEmployeeId: actorId,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorAuthId: params.authUserId ?? undefined,
        actorEmployeeId: actorId,
        eventType: 'POS_DEVICE_REGISTERED',
        targetEntityType: 'POS_DEVICE',
        targetEntityId: device.id,
        terminalId: device.posTerminalId,
        newValues: {
          companyId: companyId.toString(),
          deviceCode: device.deviceCode,
          deviceType: device.deviceType,
          storeId: device.storeId,
          posTerminalId: device.posTerminalId,
        },
        domainEvent: {
          eventType: 'pos.device.registered',
          aggregateType: 'PosDevice',
          aggregateId: device.id,
          payload: {
            companyId: companyId.toString(),
            branchId: store.branchId.toString(),
            deviceId: device.id,
            terminalId: device.posTerminalId ?? undefined,
            deviceType: device.deviceType,
            code: device.deviceCode,
          },
        },
      })

      return device
    })

    return this.mapDeviceDto(created)
  }

  async listDevices(params: {
    companyId: string | bigint
    branchId?: string | bigint
    storeId?: string
    terminalId?: string
    status?: PosDeviceStatus
    search?: string
  }): Promise<PosDeviceDto[]> {
    const companyId = BigInt(String(params.companyId))
    const where: Prisma.PosDeviceWhereInput = { companyId }
    if (params.branchId !== undefined) where.branchId = BigInt(String(params.branchId))
    if (params.storeId) where.storeId = params.storeId
    if (params.terminalId) where.posTerminalId = params.terminalId
    if (params.status) where.status = params.status
    if (params.search?.trim()) {
      const q = params.search.trim()
      where.OR = [
        { deviceCode: { contains: q, mode: 'insensitive' } },
        { deviceName: { contains: q, mode: 'insensitive' } },
        { serialNumber: { contains: q, mode: 'insensitive' } },
      ]
    }

    const rows = await prisma.posDevice.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
    })
    return rows.map((r) => this.mapDeviceDto(r))
  }

  async updateDeviceStatus(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    authUserId?: string | null
    data: unknown
  }): Promise<PosDeviceDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId =
      params.actorEmployeeId !== undefined && params.actorEmployeeId !== null
        ? BigInt(String(params.actorEmployeeId))
        : null
    const validated = UpdatePosDeviceStatusSchema.parse(params.data)

    const existing = await prisma.posDevice.findFirst({
      where: { id: validated.deviceId, companyId },
    })
    if (!existing) {
      throw new Error(`POS Device #${validated.deviceId} not found.`)
    }

    if (existing.status === 'REVOKED' && validated.status !== 'REVOKED') {
      throw new Error(
        `Device ${existing.deviceCode} has been permanently revoked and cannot be reactivated; register a new device.`
      )
    }

    const isRevoking = validated.status === 'REVOKED'
    if (isRevoking && !validated.revocationReason?.trim()) {
      throw new Error('A revocation reason is required when revoking a POS hardware device.')
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.posDevice.update({
        where: { id: existing.id },
        data: {
          status: validated.status,
          ...(isRevoking
            ? {
                revokedAt: new Date(),
                revokedByEmployeeId: actorId,
                revocationReason: validated.revocationReason?.trim() ?? null,
              }
            : {}),
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorAuthId: params.authUserId ?? undefined,
        actorEmployeeId: actorId,
        eventType: isRevoking ? 'POS_DEVICE_REVOKED' : 'POS_DEVICE_STATUS_UPDATED',
        targetEntityType: 'POS_DEVICE',
        targetEntityId: row.id,
        terminalId: row.posTerminalId,
        reason: validated.revocationReason ?? undefined,
        oldValues: {
          companyId: companyId.toString(),
          status: existing.status,
          revokedAt: existing.revokedAt?.toISOString() ?? null,
        },
        newValues: {
          companyId: companyId.toString(),
          status: row.status,
          revokedAt: row.revokedAt?.toISOString() ?? null,
        },
      })

      return row
    })

    return this.mapDeviceDto(updated)
  }

  async assignDeviceToTerminal(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    deviceId: string
    terminalId: string | null
  }): Promise<PosDeviceDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId =
      params.actorEmployeeId !== undefined && params.actorEmployeeId !== null
        ? BigInt(String(params.actorEmployeeId))
        : null

    const device = await prisma.posDevice.findFirst({
      where: { id: params.deviceId, companyId },
    })
    if (!device) {
      throw new Error(`POS Device #${params.deviceId} not found.`)
    }
    if (device.status === 'REVOKED' || device.revokedAt !== null) {
      throw new Error(`Revoked device ${device.deviceCode} cannot be assigned to a terminal.`)
    }

    if (params.terminalId) {
      const terminal = await prisma.posTerminal.findFirst({
        where: { id: params.terminalId, companyId, deletedAt: null },
        select: { id: true, storeId: true, terminalCode: true },
      })
      if (!terminal) {
        throw new Error(`POS Terminal #${params.terminalId} not found.`)
      }
      if (terminal.storeId !== device.storeId) {
        throw new Error(
          `Cannot assign device ${device.deviceCode} from another store to terminal ${terminal.terminalCode}.`
        )
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.posDevice.update({
        where: { id: device.id },
        data: { posTerminalId: params.terminalId },
      })
      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_DEVICE_ASSIGNED',
        targetEntityType: 'POS_DEVICE',
        targetEntityId: row.id,
        terminalId: params.terminalId,
        oldValues: { companyId: companyId.toString(), posTerminalId: device.posTerminalId },
        newValues: { companyId: companyId.toString(), posTerminalId: params.terminalId },
      })
      return row
    })

    return this.mapDeviceDto(updated)
  }

  async recordHeartbeat(params: {
    companyId: string | bigint
    deviceId: string
    ipAddress?: string | null
    appVersion?: string | null
  }): Promise<PosDeviceDto> {
    const companyId = BigInt(String(params.companyId))
    const device = await prisma.posDevice.findFirst({
      where: { id: params.deviceId, companyId },
    })
    if (!device) {
      throw new Error(`POS Device #${params.deviceId} not found.`)
    }
    if (device.status === 'REVOKED' || device.revokedAt !== null) {
      throw new Error(
        `Device ${device.deviceCode} is revoked and cannot check in or maintain an active POS session.`
      )
    }

    const updated = await prisma.posDevice.update({
      where: { id: device.id },
      data: {
        lastSeenAt: new Date(),
        ...(params.ipAddress !== undefined ? { ipAddress: params.ipAddress } : {}),
        ...(params.appVersion !== undefined ? { appVersion: params.appVersion } : {}),
      },
    })
    return this.mapDeviceDto(updated)
  }

  async assertDeviceActiveForTerminal(params: {
    companyId: string | bigint
    deviceId: string
    terminalId: string
  }): Promise<PosDeviceDto> {
    const companyId = BigInt(String(params.companyId))
    const device = await prisma.posDevice.findFirst({
      where: { id: params.deviceId, companyId },
    })
    if (!device) {
      throw new Error(`POS Device #${params.deviceId} not found.`)
    }
    if (device.status === 'REVOKED' || device.revokedAt !== null) {
      throw new Error(`Hardware device ${device.deviceCode} has been revoked.`)
    }
    if (device.status === 'INACTIVE' || device.status === 'MAINTENANCE') {
      throw new Error(`Hardware device ${device.deviceCode} is currently ${device.status}.`)
    }
    if (device.posTerminalId && device.posTerminalId !== params.terminalId) {
      throw new Error(
        `Hardware device ${device.deviceCode} is assigned to another terminal (${device.posTerminalId}).`
      )
    }
    return this.mapDeviceDto(device)
  }

  /**
   * Configures or updates a POS Terminal Printer.
   * Atomically guarantees at most one active default printer per terminal.
   */
  async configurePrinter(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    printerId?: string
    data: unknown
  }): Promise<PosTerminalPrinterDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId =
      params.actorEmployeeId !== undefined && params.actorEmployeeId !== null
        ? BigInt(String(params.actorEmployeeId))
        : null
    const validated = ConfigureTerminalPrinterSchema.parse(params.data)

    if (validated.connectionType === 'NETWORK' && !validated.ipAddress?.trim()) {
      throw new Error('IP address is required for NETWORK printers.')
    }

    const terminal = await prisma.posTerminal.findFirst({
      where: { id: validated.posTerminalId, companyId, deletedAt: null },
      select: { id: true, storeId: true },
    })
    if (!terminal) {
      throw new Error(`POS Terminal #${validated.posTerminalId} not found.`)
    }

    if (validated.posDeviceId) {
      const device = await prisma.posDevice.findFirst({
        where: { id: validated.posDeviceId, companyId },
        select: { id: true, storeId: true, status: true, revokedAt: true },
      })
      if (!device || device.status === 'REVOKED' || device.revokedAt !== null) {
        throw new Error('Selected POS device is missing or revoked.')
      }
      if (device.storeId !== terminal.storeId) {
        throw new Error('Printer host device must belong to the same store as the terminal.')
      }
    }

    const row = await prisma.$transaction(async (tx) => {
      if (validated.isDefault && validated.isActive) {
        await tx.posTerminalPrinter.updateMany({
          where: {
            companyId,
            posTerminalId: terminal.id,
            ...(params.printerId ? { id: { not: params.printerId } } : {}),
            isDefault: true,
          },
          data: { isDefault: false },
        })
      }

      const printer = params.printerId
        ? await tx.posTerminalPrinter.update({
            where: { id: params.printerId },
            data: {
              posDeviceId: validated.posDeviceId ?? null,
              printerName: validated.printerName,
              connectionType: validated.connectionType,
              ipAddress: validated.ipAddress ?? null,
              port: validated.port ?? null,
              paperSize: validated.paperSize,
              isDefault: validated.isDefault,
              autoPrintReceipt: validated.autoPrintReceipt,
              isActive: validated.isActive,
            },
          })
        : await tx.posTerminalPrinter.create({
            data: {
              companyId,
              posTerminalId: terminal.id,
              posDeviceId: validated.posDeviceId ?? null,
              printerName: validated.printerName,
              connectionType: validated.connectionType,
              ipAddress: validated.ipAddress ?? null,
              port: validated.port ?? null,
              paperSize: validated.paperSize,
              isDefault: validated.isDefault,
              autoPrintReceipt: validated.autoPrintReceipt,
              isActive: validated.isActive,
            },
          })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_PRINTER_CONFIGURED',
        targetEntityType: 'POS_PRINTER',
        targetEntityId: printer.id,
        terminalId: terminal.id,
        newValues: {
          companyId: companyId.toString(),
          printerName: printer.printerName,
          connectionType: printer.connectionType,
          paperSize: printer.paperSize,
          isDefault: printer.isDefault,
          autoPrintReceipt: printer.autoPrintReceipt,
          isActive: printer.isActive,
        },
      })

      return printer
    })

    return this.mapPrinterDto(row)
  }

  async listPrinters(params: {
    companyId: string | bigint
    terminalId?: string
    activeOnly?: boolean
  }): Promise<PosTerminalPrinterDto[]> {
    const companyId = BigInt(String(params.companyId))
    const rows = await prisma.posTerminalPrinter.findMany({
      where: {
        companyId,
        ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
        ...(params.activeOnly ? { isActive: true } : {}),
      },
      orderBy: [{ isDefault: 'desc' }, { printerName: 'asc' }],
    })
    return rows.map((r) => this.mapPrinterDto(r))
  }

  async deactivatePrinter(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    printerId: string
  }): Promise<PosTerminalPrinterDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId =
      params.actorEmployeeId !== undefined && params.actorEmployeeId !== null
        ? BigInt(String(params.actorEmployeeId))
        : null

    const existing = await prisma.posTerminalPrinter.findFirst({
      where: { id: params.printerId, companyId },
    })
    if (!existing) {
      throw new Error(`POS Printer #${params.printerId} not found.`)
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.posTerminalPrinter.update({
        where: { id: existing.id },
        data: { isActive: false, isDefault: false },
      })
      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_PRINTER_DEACTIVATED',
        targetEntityType: 'POS_PRINTER',
        targetEntityId: row.id,
        terminalId: row.posTerminalId,
        oldValues: { companyId: companyId.toString(), isActive: existing.isActive, isDefault: existing.isDefault },
        newValues: { companyId: companyId.toString(), isActive: false, isDefault: false },
      })
      return row
    })

    return this.mapPrinterDto(updated)
  }

  private mapDeviceDto(row: any): PosDeviceDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      branchId: row.branchId.toString(),
      storeId: row.storeId,
      posTerminalId: row.posTerminalId ?? null,
      deviceCode: row.deviceCode,
      deviceName: row.deviceName,
      deviceType: row.deviceType as PosDeviceType,
      serialNumber: row.serialNumber ?? null,
      hardwareFingerprint: row.hardwareFingerprint ?? null,
      ipAddress: row.ipAddress ?? null,
      appVersion: row.appVersion ?? null,
      status: row.status as PosDeviceStatus,
      lastSeenAt: row.lastSeenAt ? row.lastSeenAt.toISOString() : null,
      registeredByEmployeeId: row.registeredByEmployeeId?.toString() ?? null,
      revokedByEmployeeId: row.revokedByEmployeeId?.toString() ?? null,
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      revocationReason: row.revocationReason ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private mapPrinterDto(row: any): PosTerminalPrinterDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      posTerminalId: row.posTerminalId,
      posDeviceId: row.posDeviceId ?? null,
      printerName: row.printerName,
      connectionType: row.connectionType,
      ipAddress: row.ipAddress ?? null,
      port: row.port ?? null,
      paperSize: row.paperSize,
      isDefault: row.isDefault,
      autoPrintReceipt: row.autoPrintReceipt,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const posDeviceService = new PosDeviceService()

