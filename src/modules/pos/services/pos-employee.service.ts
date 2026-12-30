/**
 * POS Employee Assignment, Operator PIN Lifecycle & Role Governance Service
 * Feature: 014-pos-management-module (US2: T025)
 */

import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db/prisma'
import {
  AssignTerminalEmployeeSchema,
  SetEmployeePinSchema,
  VerifyEmployeePinSchema,
} from '../schemas/pos-rbac.schema'
import type {
  PosPinCredentialSummaryDto,
  PosRoleTemplateKey,
  PosTerminalEmployeeDto,
} from '../types/pos.types'
import { posAuditService } from './pos-audit.service'
import { PosAuthorizationError, posAuthorizationService } from './pos-authorization.service'
import { posPinService } from './pos-pin.service'

const POS_ROLE_KEYS: PosRoleTemplateKey[] = [
  'pos_administrator',
  'pos_manager',
  'senior_cashier',
  'cashier',
  'sales_associate',
  'stock_controller',
  'pos_auditor',
]

export interface PosTerminalEmployeeWithPinDto extends PosTerminalEmployeeDto {
  employeeStatus: string
  jobTitle?: string | null
  email?: string | null
  pinSummary: PosPinCredentialSummaryDto
}

export interface PosAssignedTerminalOptionDto {
  terminalId: string
  terminalCode: string
  name: string
  storeId: string
  storeName: string
  branchId: string
  branchName: string
  assignedWarehouseId: string
  terminalType: string
  allowOfflineSales: boolean
  isPrimary: boolean
  validFrom: string
  validUntil?: string | null
}

export interface PosRoleMatrixEntryDto {
  roleId: string
  roleKey: string
  name: string
  description: string | null
  activeEmployeeCount: number
  permissionKeys: string[]
}

export class PosEmployeeService {
  /**
   * Assigns an ACTIVE employee within branch/company scope to a POS terminal,
   * validating time-bounded intervals and preventing overlapping active assignments.
   */
  async assignEmployee(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    data: unknown
  }): Promise<PosTerminalEmployeeWithPinDto> {
    const companyId = BigInt(String(params.companyId))
    const validated = AssignTerminalEmployeeSchema.parse(params.data)
    const employeeId = BigInt(validated.employeeId)
    const validFrom = validated.validFrom ? new Date(validated.validFrom) : new Date()
    const validUntil = validated.validUntil ? new Date(validated.validUntil) : null

    if (validUntil && validUntil <= validFrom) {
      throw new Error('Assignment validUntil timestamp must be strictly after validFrom.')
    }

    const terminal = await prisma.posTerminal.findFirst({
      where: { id: validated.terminalId, companyId, deletedAt: null },
      select: { id: true, branchId: true, storeId: true, status: true, terminalCode: true },
    })
    if (!terminal) {
      throw new Error(`POS Terminal #${validated.terminalId} not found.`)
    }
    if (terminal.status === 'DECOMMISSIONED') {
      throw new Error('Cannot assign employees to a decommissioned terminal.')
    }

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        primaryBranch: { select: { id: true, companyId: true } },
        roleAssignments: {
          where: {
            status: 'ACTIVE',
            effectiveFrom: { lte: new Date() },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date() } }],
          },
          include: { scopes: true },
        },
        posCredential: {
          select: {
            employeeId: true,
            pinLength: true,
            failedAttempts: true,
            lockedUntil: true,
            lastVerifiedAt: true,
            pinUpdatedAt: true,
          },
        },
      },
    })

    if (!employee) {
      throw new Error(`Employee #${validated.employeeId} not found.`)
    }
    if (employee.primaryBranch.companyId !== companyId) {
      throw new PosAuthorizationError(
        'Cannot assign employee belonging to a different company.',
        'RBAC_DENIED'
      )
    }
    if (employee.status !== 'ACTIVE') {
      throw new PosAuthorizationError(
        `Employee #${validated.employeeId} is ${employee.status} and cannot be assigned to a POS terminal.`,
        'EMPLOYEE_INACTIVE'
      )
    }

    // Verify branch scope: primaryBranch matches terminal OR employee has a branch/company scope covering terminal.branchId
    const hasBranchScope =
      employee.primaryBranchId === terminal.branchId ||
      employee.roleAssignments.some(
        (ra) =>
          ra.scopeType === 'GLOBAL' ||
          ra.scopeType === 'COMPANY' ||
          ra.scopes.some((sc) => sc.branchId === terminal.branchId)
      )

    if (!hasBranchScope) {
      throw new PosAuthorizationError(
        `Employee #${validated.employeeId} does not hold authorization scope for branch #${terminal.branchId.toString()}.`,
        'RBAC_DENIED'
      )
    }

    // Check overlapping active assignments on this terminal
    const existingActive = await prisma.posTerminalEmployee.findMany({
      where: {
        posTerminalId: terminal.id,
        employeeId,
        isActive: true,
      },
      select: { id: true, validFrom: true, validUntil: true },
    })

    const hasOverlap = existingActive.some((ex) => {
      const exEnd = ex.validUntil ? ex.validUntil.getTime() : Number.POSITIVE_INFINITY
      const reqEnd = validUntil ? validUntil.getTime() : Number.POSITIVE_INFINITY
      return ex.validFrom.getTime() <= reqEnd && validFrom.getTime() <= exEnd
    })

    if (hasOverlap) {
      throw new Error(
        'Conflict: employee already has an overlapping active assignment on this POS terminal.'
      )
    }

    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    const assignment = await prisma.$transaction(async (tx) => {
      const created = await tx.posTerminalEmployee.create({
        data: {
          companyId,
          posTerminalId: terminal.id,
          employeeId,
          assignedByEmployeeId: actorId,
          validFrom,
          validUntil,
          isPrimary: validated.isPrimary,
          isActive: true,
          notes: validated.notes ?? null,
        },
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeNumber: true,
              status: true,
              jobTitle: true,
              email: true,
            },
          },
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        targetEmployeeId: employeeId,
        eventType: 'POS_EMPLOYEE_ASSIGNED',
        targetEntityType: 'POS_TERMINAL_EMPLOYEE',
        targetEntityId: created.id,
        terminalId: terminal.id,
        newValues: {
          terminalId: terminal.id,
          terminalCode: terminal.terminalCode,
          employeeId: employeeId.toString(),
          validFrom: validFrom.toISOString(),
          validUntil: validUntil ? validUntil.toISOString() : null,
          isPrimary: validated.isPrimary,
        },
        domainEvent: {
          id: randomUUID(),
          eventType: 'pos.employee.assigned',
          aggregateType: 'POS_TERMINAL_EMPLOYEE',
          aggregateId: created.id,
          timestamp: created.assignedAt.toISOString(),
          payload: {
            companyId: companyId.toString(),
            terminalId: terminal.id,
            employeeId: employeeId.toString(),
            assignmentId: created.id,
            actorEmployeeId: actorId ? actorId.toString() : undefined,
          },
        },
      })

      return created
    })

    return this.mapEmployeeAssignment(assignment, employee.posCredential)
  }

  /**
   * History-preserving revocation of an employee's terminal assignment.
   */
  async revokeAssignment(params: {
    companyId: string | bigint
    assignmentId: string
    actorEmployeeId: string | bigint
    reason?: string | null
  }): Promise<PosTerminalEmployeeWithPinDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId = BigInt(String(params.actorEmployeeId))

    const existing = await prisma.posTerminalEmployee.findFirst({
      where: { id: params.assignmentId, companyId },
      include: {
        employee: {
          include: {
            posCredential: {
              select: {
                employeeId: true,
                pinLength: true,
                failedAttempts: true,
                lockedUntil: true,
                lastVerifiedAt: true,
                pinUpdatedAt: true,
              },
            },
          },
        },
      },
    })

    if (!existing) {
      throw new Error(`POS terminal assignment #${params.assignmentId} not found.`)
    }
    if (!existing.isActive) {
      return this.mapEmployeeAssignment(existing, existing.employee.posCredential)
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.posTerminalEmployee.update({
        where: { id: existing.id },
        data: {
          isActive: false,
          revokedByEmployeeId: actorId,
          revokedAt: new Date(),
        },
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeNumber: true,
              status: true,
              jobTitle: true,
              email: true,
            },
          },
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        targetEmployeeId: existing.employeeId,
        eventType: 'POS_EMPLOYEE_UNASSIGNED',
        targetEntityType: 'POS_TERMINAL_EMPLOYEE',
        targetEntityId: existing.id,
        terminalId: existing.posTerminalId,
        oldValues: { isActive: true, validFrom: existing.validFrom.toISOString() },
        newValues: { isActive: false, revokedAt: new Date().toISOString() },
        reason: params.reason ?? 'Terminal access revoked',
        domainEvent: {
          id: randomUUID(),
          eventType: 'pos.employee.unassigned',
          aggregateType: 'POS_TERMINAL_EMPLOYEE',
          aggregateId: existing.id,
          timestamp: new Date().toISOString(),
          payload: {
            companyId: companyId.toString(),
            terminalId: existing.posTerminalId,
            employeeId: existing.employeeId.toString(),
            assignmentId: existing.id,
            actorEmployeeId: actorId.toString(),
          },
        },
      })

      return row
    })

    return this.mapEmployeeAssignment(updated, existing.employee.posCredential)
  }

  /**
   * Lists employees assigned to a terminal alongside PIN credential status summaries
   * (never exposes pinHash).
   */
  async listTerminalEmployees(
    companyIdInput: string | bigint,
    terminalId: string,
    includeInactive = false
  ): Promise<PosTerminalEmployeeWithPinDto[]> {
    const companyId = BigInt(String(companyIdInput))
    const rows = await prisma.posTerminalEmployee.findMany({
      where: {
        companyId,
        posTerminalId: terminalId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
            status: true,
            jobTitle: true,
            email: true,
            posCredential: {
              select: {
                employeeId: true,
                pinLength: true,
                failedAttempts: true,
                lockedUntil: true,
                lastVerifiedAt: true,
                pinUpdatedAt: true,
              },
            },
          },
        },
      },
      orderBy: [{ isActive: 'desc' }, { isPrimary: 'desc' }, { assignedAt: 'desc' }],
    })

    return rows.map((r) => this.mapEmployeeAssignment(r, r.employee.posCredential))
  }

  /**
   * Returns active company employees eligible to be assigned to a terminal.
   */
  async listEligibleEmployees(companyIdInput: string | bigint, search?: string) {
    const companyId = BigInt(String(companyIdInput))
    const rows = await prisma.employee.findMany({
      where: {
        primaryBranch: { companyId },
        status: 'ACTIVE',
        ...(search?.trim()
          ? {
              OR: [
                { firstName: { contains: search.trim(), mode: 'insensitive' } },
                { lastName: { contains: search.trim(), mode: 'insensitive' } },
                { employeeNumber: { contains: search.trim(), mode: 'insensitive' } },
                { email: { contains: search.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        primaryBranch: { select: { name: true } },
        posCredential: {
          select: {
            employeeId: true,
            pinLength: true,
            failedAttempts: true,
            lockedUntil: true,
            lastVerifiedAt: true,
            pinUpdatedAt: true,
          },
        },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      take: 100,
    })

    return rows.map((emp) => ({
      employeeId: emp.id.toString(),
      employeeNumber: emp.employeeNumber,
      fullName: `${emp.firstName} ${emp.lastName}`.trim(),
      email: emp.email,
      jobTitle: emp.jobTitle,
      primaryBranchId: emp.primaryBranchId.toString(),
      branchName: emp.primaryBranch?.name ?? '',
      pinConfigured: Boolean(emp.posCredential),
      pinLockedUntil: emp.posCredential?.lockedUntil?.toISOString() ?? null,
    }))
  }

  /**
   * Lists currently active terminals where the operator holds a valid, non-expired assignment.
   */
  async listAssignedActiveTerminals(
    companyIdInput: string | bigint,
    employeeIdInput: string | bigint
  ): Promise<PosAssignedTerminalOptionDto[]> {
    const companyId = BigInt(String(companyIdInput))
    const employeeId = BigInt(String(employeeIdInput))
    const now = new Date()

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, status: true },
    })
    if (!employee || employee.status !== 'ACTIVE') {
      return []
    }

    const assignments = await prisma.posTerminalEmployee.findMany({
      where: {
        companyId,
        employeeId,
        isActive: true,
        validFrom: { lte: now },
        OR: [{ validUntil: null }, { validUntil: { gte: now } }],
        posTerminal: {
          deletedAt: null,
          status: 'ACTIVE',
        },
      },
      include: {
        posTerminal: {
          include: {
            store: { select: { name: true } },
            branch: { select: { name: true } },
          },
        },
      },
      orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'asc' }],
    })

    return assignments.map((a) => ({
      terminalId: a.posTerminal.id,
      terminalCode: a.posTerminal.terminalCode,
      name: a.posTerminal.name,
      storeId: a.posTerminal.storeId,
      storeName: a.posTerminal.store?.name ?? '',
      branchId: a.posTerminal.branchId.toString(),
      branchName: a.posTerminal.branch?.name ?? '',
      assignedWarehouseId: a.posTerminal.assignedWarehouseId.toString(),
      terminalType: a.posTerminal.terminalType,
      allowOfflineSales: a.posTerminal.allowOfflineSales,
      isPrimary: a.isPrimary,
      validFrom: a.validFrom.toISOString(),
      validUntil: a.validUntil ? a.validUntil.toISOString() : null,
    }))
  }

  async setEmployeePin(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    data: unknown
  }): Promise<PosPinCredentialSummaryDto> {
    const validated = SetEmployeePinSchema.parse(params.data)
    return posPinService.setEmployeePin(
      params.companyId,
      validated.employeeId,
      validated.pin,
      params.actorEmployeeId
    )
  }

  /**
   * Verifies an operator or supervisor PIN challenge with full RBAC + ABAC enforcement.
   */
  async verifyOperatorPin(params: {
    companyId: string | bigint
    requesterEmployeeId?: string | bigint | null
    data: unknown
  }) {
    const companyId = BigInt(String(params.companyId))
    const validated = VerifyEmployeePinSchema.parse(params.data)
    const empId = BigInt(validated.employeeId)

    const isSupervisorOverride = validated.purpose === 'SUPERVISOR_OVERRIDE'

    await posAuthorizationService.assertAccess({
      companyId,
      employeeId: empId,
      terminalId: validated.terminalId,
      requiredPermission: isSupervisorOverride ? 'pos.approval.pin_override' : 'pos.pin.verify',
      requireActiveTerminal: true,
      requireAssignedToTerminal: !isSupervisorOverride,
    })

    const result = await posPinService.verifyEmployeePin(
      companyId,
      validated.terminalId,
      empId,
      validated.pin,
      validated.purpose
    )

    let approvalId: string | null = null
    if (isSupervisorOverride && result.verified) {
      const terminal = await prisma.posTerminal.findFirst({
        where: { id: validated.terminalId, companyId },
        select: { id: true, branchId: true, storeId: true },
      })
      if (!terminal) {
        throw new Error(`POS Terminal #${validated.terminalId} not found.`)
      }
      const requesterId = params.requesterEmployeeId
        ? BigInt(String(params.requesterEmployeeId))
        : empId
      const now = new Date()
      const approval = await prisma.posActionApproval.create({
        data: {
          companyId,
          branchId: terminal.branchId,
          storeId: terminal.storeId,
          posTerminalId: terminal.id,
          operationType: validated.operationType ?? 'PRICE_OVERRIDE',
          referenceEntityType: 'POS_OVERRIDE',
          referenceEntityId: terminal.id,
          requestedByEmployeeId: requesterId,
          approverEmployeeId: empId,
          inventoryItemId: validated.inventoryItemId
            ? BigInt(validated.inventoryItemId)
            : null,
          status: 'APPROVED',
          reason: validated.reason || 'Supervisor PIN override verified',
          decisionNotes: 'Inline Supervisor PIN Override verified',
          decidedAt: now,
          expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
        },
        select: { id: true },
      })
      approvalId = approval.id
    }

    const emp = await prisma.employee.findUnique({
      where: { id: empId },
      select: { firstName: true, lastName: true, employeeNumber: true },
    })

    return {
      ...result,
      approvalId,
      employeeName: emp ? `${emp.firstName} ${emp.lastName}`.trim() : validated.employeeId,
      employeeNumber: emp?.employeeNumber ?? null,
    }
  }

  async unlockEmployeePin(params: {
    companyId: string | bigint
    employeeId: string | bigint
    actorEmployeeId: string | bigint
  }): Promise<PosPinCredentialSummaryDto> {
    return posPinService.unlockEmployeePin(
      params.companyId,
      params.employeeId,
      params.actorEmployeeId
    )
  }

  /**
   * Lists the 7 POS Role templates with live assigned employee counts & effective permissions,
   * alongside the complete catalog of registered POS permissions.
   */
  async getPosRolesAndMatrix(companyIdInput: string | bigint) {
    const companyId = BigInt(String(companyIdInput))
    const [roles, posPermissions] = await Promise.all([
      prisma.role.findMany({
        where: { key: { in: POS_ROLE_KEYS } },
        include: {
          rolePermissions: {
            include: {
              permission: { select: { key: true } },
            },
          },
          assignments: {
            where: {
              status: 'ACTIVE',
              employee: { primaryBranch: { companyId } },
            },
            select: { id: true },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.permission.findMany({
        where: { key: { startsWith: 'pos.' } },
        select: {
          key: true,
          resource: true,
          action: true,
          displayName: true,
          sensitivity: true,
        },
        orderBy: { key: 'asc' },
      }),
    ])

    const roleEntries: PosRoleMatrixEntryDto[] = roles.map((r) => ({
      roleId: r.id,
      roleKey: r.key,
      name: r.name,
      description: r.description,
      activeEmployeeCount: r.assignments.length,
      permissionKeys: r.rolePermissions.map((rp) => rp.permission.key).sort(),
    }))

    return {
      roles: roleEntries,
      permissions: posPermissions,
    }
  }

  private mapEmployeeAssignment(
    row: any,
    pinCred: {
      employeeId: bigint
      pinLength: number
      failedAttempts: number
      lockedUntil: Date | null
      lastVerifiedAt: Date | null
      pinUpdatedAt: Date
    } | null
  ): PosTerminalEmployeeWithPinDto {
    const fullName = row.employee
      ? `${row.employee.firstName} ${row.employee.lastName}`.trim()
      : undefined
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      posTerminalId: row.posTerminalId,
      employeeId: row.employeeId.toString(),
      employeeName: fullName,
      employeeCode: row.employee?.employeeNumber ?? null,
      employeeStatus: row.employee?.status ?? 'UNKNOWN',
      jobTitle: row.employee?.jobTitle ?? null,
      email: row.employee?.email ?? null,
      assignedByEmployeeId: row.assignedByEmployeeId ? row.assignedByEmployeeId.toString() : null,
      assignedAt: row.assignedAt.toISOString(),
      validFrom: row.validFrom.toISOString(),
      validUntil: row.validUntil ? row.validUntil.toISOString() : null,
      isPrimary: row.isPrimary,
      isActive: row.isActive,
      revokedByEmployeeId: row.revokedByEmployeeId ? row.revokedByEmployeeId.toString() : null,
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      notes: row.notes ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      pinSummary: pinCred
        ? {
            employeeId: pinCred.employeeId.toString(),
            isConfigured: true,
            pinLength: pinCred.pinLength,
            failedAttempts: pinCred.failedAttempts,
            lockedUntil: pinCred.lockedUntil?.toISOString() ?? null,
            lastVerifiedAt: pinCred.lastVerifiedAt?.toISOString() ?? null,
            pinUpdatedAt: pinCred.pinUpdatedAt.toISOString(),
          }
        : {
            employeeId: row.employeeId.toString(),
            isConfigured: false,
            failedAttempts: 0,
          },
    }
  }
}

export const posEmployeeService = new PosEmployeeService()

