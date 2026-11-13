import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { prisma } from '@/lib/db/prisma'
import { posAuditService } from './pos-audit.service'
import type { PosPinCredentialSummaryDto } from '../types/pos.types'

const scryptAsync = promisify(scrypt)

const SCRYPT_KEY_LENGTH = 64
const DEFAULT_MAX_FAILED_ATTEMPTS = 5
const DEFAULT_LOCKOUT_MINUTES = 15

export class PosPinError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'WEAK_PIN'
      | 'NOT_CONFIGURED'
      | 'PIN_LOCKED'
      | 'INVALID_PIN'
      | 'EMPLOYEE_NOT_FOUND'
  ) {
    super(message)
    this.name = 'PosPinError'
  }
}

export class PosPinService {
  /**
   * Validates PIN digits & rejects trivial repeating/sequential PINs.
   */
  validatePinComplexity(pin: string): void {
    if (!/^\d{4,12}$/.test(pin)) {
      throw new PosPinError('PIN must be 4 to 12 numeric digits', 'WEAK_PIN')
    }

    if (/^(\d)\1+$/.test(pin)) {
      throw new PosPinError(
        'PIN cannot consist of a single repeated digit',
        'WEAK_PIN'
      )
    }

    let isAsc = true
    let isDesc = true
    for (let i = 1; i < pin.length; i++) {
      const prev = Number(pin[i - 1])
      const curr = Number(pin[i])
      if (curr !== prev + 1) isAsc = false
      if (curr !== prev - 1) isDesc = false
    }
    if (isAsc || isDesc) {
      throw new PosPinError(
        'PIN cannot be a simple consecutive ascending or descending sequence',
        'WEAK_PIN'
      )
    }
  }

  async hashPin(pin: string): Promise<string> {
    this.validatePinComplexity(pin)
    const salt = randomBytes(16).toString('hex')
    const derived = (await scryptAsync(pin, salt, SCRYPT_KEY_LENGTH)) as Buffer
    return `scrypt:${salt}:${derived.toString('hex')}`
  }

  async comparePinHash(pin: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split(':')
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return false
    }
    const [, salt, hashHex] = parts
    const expectedBuffer = Buffer.from(hashHex, 'hex')
    const derivedBuffer = (await scryptAsync(
      pin,
      salt,
      expectedBuffer.length
    )) as Buffer
    if (expectedBuffer.length !== derivedBuffer.length) {
      return false
    }
    return timingSafeEqual(expectedBuffer, derivedBuffer)
  }

  private async resolveLockoutPolicy(companyId: bigint, terminalId?: string) {
    const settings = await prisma.posSetting.findMany({
      where: {
        companyId,
        settingGroup: { in: ['GENERAL', 'CHECKOUT'] },
        settingKey: { in: ['pin_max_attempts', 'pin_lockout_minutes'] },
        ...(terminalId ? { OR: [{ posTerminalId: null }, { posTerminalId: terminalId }] } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    })

    let maxAttempts = DEFAULT_MAX_FAILED_ATTEMPTS
    let lockoutMinutes = DEFAULT_LOCKOUT_MINUTES

    const maxSetting =
      settings.find((s) => s.posTerminalId === terminalId && s.settingKey === 'pin_max_attempts') ??
      settings.find((s) => s.scopeType === 'COMPANY' && s.settingKey === 'pin_max_attempts')
    if (maxSetting && Number(maxSetting.settingValue) > 0) {
      maxAttempts = Number(maxSetting.settingValue)
    }

    const minSetting =
      settings.find((s) => s.posTerminalId === terminalId && s.settingKey === 'pin_lockout_minutes') ??
      settings.find((s) => s.scopeType === 'COMPANY' && s.settingKey === 'pin_lockout_minutes')
    if (minSetting && Number(minSetting.settingValue) > 0) {
      lockoutMinutes = Number(minSetting.settingValue)
    }

    return { maxAttempts, lockoutMinutes }
  }

  async setEmployeePin(
    companyId: string | bigint,
    employeeId: string | bigint,
    rawPin: string,
    actorEmployeeId?: string | bigint | null
  ): Promise<PosPinCredentialSummaryDto> {
    const cid = BigInt(String(companyId))
    const empId = BigInt(String(employeeId))
    const employee = await prisma.employee.findUnique({
      where: { id: empId },
      select: { id: true, status: true },
    })

    if (!employee) {
      throw new PosPinError(`Employee ${empId.toString()} not found`, 'EMPLOYEE_NOT_FOUND')
    }

    const pinHash = await this.hashPin(rawPin)
    const now = new Date()

    const credential = await prisma.$transaction(async (tx) => {
      const upserted = await tx.employeePosCredential.upsert({
        where: { employeeId: empId },
        create: {
          companyId: cid,
          employeeId: empId,
          pinHash,
          pinLength: rawPin.length,
          failedAttempts: 0,
          lockedUntil: null,
          pinUpdatedAt: now,
          updatedByEmployeeId:
            actorEmployeeId !== undefined && actorEmployeeId !== null
              ? BigInt(String(actorEmployeeId))
              : null,
        },
        update: {
          pinHash,
          pinLength: rawPin.length,
          failedAttempts: 0,
          lockedUntil: null,
          lastFailedAt: null,
          pinUpdatedAt: now,
          updatedByEmployeeId:
            actorEmployeeId !== undefined && actorEmployeeId !== null
              ? BigInt(String(actorEmployeeId))
              : null,
        },
        select: {
          employeeId: true,
          pinLength: true,
          failedAttempts: true,
          lockedUntil: true,
          lastVerifiedAt: true,
          pinUpdatedAt: true,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId: cid,
        actorEmployeeId: actorEmployeeId ?? empId,
        eventType: 'POS_PIN_UPDATED',
        targetEntityType: 'POS_PIN',
        targetEntityId: empId.toString(),
        targetEmployeeId: empId,
        newValues: { pinLength: rawPin.length },
      })

      return upserted
    })

    return {
      employeeId: credential.employeeId.toString(),
      isConfigured: true,
      pinLength: credential.pinLength,
      failedAttempts: credential.failedAttempts,
      lockedUntil: credential.lockedUntil?.toISOString() ?? null,
      lastVerifiedAt: credential.lastVerifiedAt?.toISOString() ?? null,
      pinUpdatedAt: credential.pinUpdatedAt.toISOString(),
    }
  }

  async verifyEmployeePin(
    companyId: string | bigint,
    terminalId: string,
    employeeId: string | bigint,
    rawPin: string,
    purpose: 'CASHIER_SWITCH' | 'SENSITIVE_REAUTH' | 'SUPERVISOR_OVERRIDE' = 'SENSITIVE_REAUTH'
  ): Promise<{
    verified: boolean
    employeeId: string
    purpose: string
    verifiedAt: string
  }> {
    const cid = BigInt(String(companyId))
    const empId = BigInt(String(employeeId))

    const credential = await prisma.employeePosCredential.findUnique({
      where: { employeeId: empId },
    })

    if (!credential || credential.companyId !== cid) {
      throw new PosPinError('POS PIN is not configured for this employee', 'NOT_CONFIGURED')
    }

    const now = new Date()
    if (credential.lockedUntil && credential.lockedUntil > now) {
      await posAuditService.record({
        companyId: cid,
        actorEmployeeId: empId,
        targetEmployeeId: empId,
        terminalId,
        eventType: 'POS_PIN_LOCKED_ATTEMPT',
        targetEntityType: 'POS_PIN',
        targetEntityId: empId.toString(),
        newValues: { purpose, lockedUntil: credential.lockedUntil.toISOString() },
      })
      throw new PosPinError(
        `PIN verification is locked until ${credential.lockedUntil.toISOString()}`,
        'PIN_LOCKED'
      )
    }

    const isMatch = await this.comparePinHash(rawPin, credential.pinHash)
    if (!isMatch) {
      const policy = await this.resolveLockoutPolicy(cid, terminalId)
      const nextAttempts = credential.failedAttempts + 1
      const lockedUntil =
        nextAttempts >= policy.maxAttempts
          ? new Date(now.getTime() + policy.lockoutMinutes * 60_000)
          : null

      await prisma.$transaction(async (tx) => {
        await tx.employeePosCredential.update({
          where: { id: credential.id },
          data: {
            failedAttempts: nextAttempts,
            lastFailedAt: now,
            lockedUntil,
          },
        })

        await posAuditService.recordInTx(tx, {
          companyId: cid,
          actorEmployeeId: empId,
          targetEmployeeId: empId,
          terminalId,
          eventType: lockedUntil ? 'POS_PIN_LOCKED' : 'POS_PIN_VERIFY_FAILED',
          targetEntityType: 'POS_PIN',
          targetEntityId: empId.toString(),
          newValues: {
            purpose,
            failedAttempts: nextAttempts,
            lockedUntil: lockedUntil?.toISOString() ?? null,
          },
        })
      })

      throw new PosPinError(
        lockedUntil
          ? `Too many failed PIN attempts. Account locked until ${lockedUntil.toISOString()}`
          : 'Invalid POS PIN entered',
        lockedUntil ? 'PIN_LOCKED' : 'INVALID_PIN'
      )
    }

    await prisma.$transaction(async (tx) => {
      await tx.employeePosCredential.update({
        where: { id: credential.id },
        data: {
          failedAttempts: 0,
          lockedUntil: null,
          lastVerifiedAt: now,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId: cid,
        actorEmployeeId: empId,
        targetEmployeeId: empId,
        terminalId,
        eventType: 'POS_PIN_VERIFIED',
        targetEntityType: 'POS_PIN',
        targetEntityId: empId.toString(),
        newValues: { purpose },
      })
    })

    return {
      verified: true,
      employeeId: empId.toString(),
      purpose,
      verifiedAt: now.toISOString(),
    }
  }

  async unlockEmployeePin(
    companyId: string | bigint,
    employeeId: string | bigint,
    actorEmployeeId: string | bigint
  ): Promise<PosPinCredentialSummaryDto> {
    const cid = BigInt(String(companyId))
    const empId = BigInt(String(employeeId))

    const existing = await prisma.employeePosCredential.findUnique({
      where: { employeeId: empId },
    })

    if (!existing || existing.companyId !== cid) {
      throw new PosPinError('POS PIN credential not found for employee', 'NOT_CONFIGURED')
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.employeePosCredential.update({
        where: { id: existing.id },
        data: {
          failedAttempts: 0,
          lockedUntil: null,
          updatedByEmployeeId: BigInt(String(actorEmployeeId)),
        },
        select: {
          employeeId: true,
          pinLength: true,
          failedAttempts: true,
          lockedUntil: true,
          lastVerifiedAt: true,
          pinUpdatedAt: true,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId: cid,
        actorEmployeeId,
        targetEmployeeId: empId,
        eventType: 'POS_PIN_UNLOCKED',
        targetEntityType: 'POS_PIN',
        targetEntityId: empId.toString(),
      })

      return row
    })

    return {
      employeeId: updated.employeeId.toString(),
      isConfigured: true,
      pinLength: updated.pinLength,
      failedAttempts: updated.failedAttempts,
      lockedUntil: updated.lockedUntil?.toISOString() ?? null,
      lastVerifiedAt: updated.lastVerifiedAt?.toISOString() ?? null,
      pinUpdatedAt: updated.pinUpdatedAt.toISOString(),
    }
  }

  async getPinStatusSummary(
    companyId: string | bigint,
    employeeId: string | bigint
  ): Promise<PosPinCredentialSummaryDto> {
    const cid = BigInt(String(companyId))
    const empId = BigInt(String(employeeId))

    const row = await prisma.employeePosCredential.findFirst({
      where: { companyId: cid, employeeId: empId },
      select: {
        employeeId: true,
        pinLength: true,
        failedAttempts: true,
        lockedUntil: true,
        lastVerifiedAt: true,
        pinUpdatedAt: true,
      },
    })

    if (!row) {
      return {
        employeeId: empId.toString(),
        isConfigured: false,
        failedAttempts: 0,
      }
    }

    return {
      employeeId: row.employeeId.toString(),
      isConfigured: true,
      pinLength: row.pinLength,
      failedAttempts: row.failedAttempts,
      lockedUntil: row.lockedUntil?.toISOString() ?? null,
      lastVerifiedAt: row.lastVerifiedAt?.toISOString() ?? null,
      pinUpdatedAt: row.pinUpdatedAt.toISOString(),
    }
  }
}

export const posPinService = new PosPinService()

