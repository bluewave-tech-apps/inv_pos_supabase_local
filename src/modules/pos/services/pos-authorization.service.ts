import { prisma } from '@/lib/db/prisma'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import type {
  PosAbacEvaluationResult,
  PosApprovalOperationType,
} from '../types/pos.types'

export interface PosAuthorizationContext {
  companyId: string | bigint
  employeeId: string | bigint
  authUserId?: string | null
  requiredPermission: string
  legacyAliasPermission?: string
  terminalId?: string
  warehouseId?: string | bigint
  posSessionId?: string | bigint
  registerSessionId?: string | bigint
  requestedDiscountPercent?: number
  requestedRefundAmount?: number
  isOfflineOperation?: boolean
  requireActiveTerminal?: boolean
  requireAssignedToTerminal?: boolean
  skipThresholdLookup?: boolean
}

export class PosAuthorizationError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'EMPLOYEE_INACTIVE'
      | 'RBAC_DENIED'
      | 'TERMINAL_NOT_FOUND'
      | 'TERMINAL_NOT_ACTIVE'
      | 'TERMINAL_UNASSIGNED'
      | 'SELF_SERVICE_RESTRICTED'
      | 'OFFLINE_DISABLED'
      | 'WAREHOUSE_UNAUTHORIZED'
      | 'APPROVAL_REQUIRED'
      | 'SELF_APPROVAL_FORBIDDEN' = 'RBAC_DENIED'
  ) {
    super(message)
    this.name = 'PosAuthorizationError'
  }
}

const SELF_SERVICE_RESTRICTED_PERMS = new Set([
  'pos.discount.apply',
  'pos.discount.override',
  'pos.price.override',
  'pos.return.create',
  'pos.return.override',
  'pos.session.cash_movement',
  'pos.register_session.open',
  'pos.register_session.close',
])

export class PosAuthorizationService {
  /**
   * Unified RBAC + ABAC policy evaluator covering employee status, role/override permissions,
   * branch/warehouse scope, terminal assignment & validity dates, terminal status & capabilities,
   * discount/refund thresholds, and self-service kiosk restrictions.
   */
  async evaluate(
    context: PosAuthorizationContext
  ): Promise<PosAbacEvaluationResult> {
    const cid = BigInt(String(context.companyId))
    const empId = BigInt(String(context.employeeId))

    const employee = await prisma.employee.findUnique({
      where: { id: empId },
      select: { id: true, status: true, primaryBranchId: true },
    })

    if (!employee || employee.status !== 'ACTIVE') {
      return {
        allowed: false,
        reason: 'Employee is missing or not in ACTIVE status',
        requiresApproval: false,
      }
    }

    // Resolve terminal context if provided
    let terminal: {
      id: string
      companyId: bigint
      branchId: bigint
      storeId: string
      assignedWarehouseId: bigint
      status: string
      terminalType: string
      allowOfflineSales: boolean
      allowDiscounts: boolean
      allowReturns: boolean
      warehouseSelectionPolicy: string
      returnWarehousePolicy: string
      deletedAt: Date | null
    } | null = null

    if (context.terminalId) {
      terminal = await prisma.posTerminal.findFirst({
        where: {
          id: context.terminalId,
          companyId: cid,
          deletedAt: null,
        },
        select: {
          id: true,
          companyId: true,
          branchId: true,
          storeId: true,
          assignedWarehouseId: true,
          status: true,
          terminalType: true,
          allowOfflineSales: true,
          allowDiscounts: true,
          allowReturns: true,
          warehouseSelectionPolicy: true,
          returnWarehousePolicy: true,
          deletedAt: true,
        },
      })

      if (!terminal) {
        return {
          allowed: false,
          reason: `POS Terminal ${context.terminalId} not found`,
          requiresApproval: false,
        }
      }
    }

    const branchIdStr = terminal?.branchId.toString()
    const warehouseIdStr = context.warehouseId ? String(context.warehouseId) : undefined

    // 1. Evaluate RBAC permission (checking primary + legacy alias if supplied)
    const primaryRbac = await authorizeOperation({
      employeeId: empId.toString(),
      requiredPermission: context.requiredPermission,
      branchId: branchIdStr,
      warehouseId: warehouseIdStr,
    })

    let rbacAllowed = primaryRbac.allowed
    if (!rbacAllowed && context.legacyAliasPermission) {
      const aliasRbac = await authorizeOperation({
        employeeId: empId.toString(),
        requiredPermission: context.legacyAliasPermission,
        branchId: branchIdStr,
        warehouseId: warehouseIdStr,
      })
      rbacAllowed = aliasRbac.allowed
    }

    if (!rbacAllowed) {
      return {
        allowed: false,
        reason: `Missing required permission: ${context.requiredPermission}`,
        requiresApproval: false,
      }
    }

    let cachedAdminAllowed: boolean | null = null
    const isAdminBypassAllowed = async (): Promise<boolean> => {
      if (cachedAdminAllowed !== null) return cachedAdminAllowed
      const adminRbac = await authorizeOperation({
        employeeId: empId.toString(),
        requiredPermission: 'pos.terminal.manage',
        branchId: branchIdStr,
      })
      cachedAdminAllowed = adminRbac.allowed
      return cachedAdminAllowed
    }

    if (terminal) {
      if (context.requireActiveTerminal && terminal.status !== 'ACTIVE') {
        return {
          allowed: false,
          reason: `Terminal is ${terminal.status}; must be ACTIVE for operations`,
          requiresApproval: false,
        }
      }

      if (context.isOfflineOperation && !terminal.allowOfflineSales) {
        return {
          allowed: false,
          reason: 'Offline sales are disabled on this POS terminal',
          requiresApproval: false,
        }
      }

      if (
        terminal.terminalType === 'SELF_SERVICE' &&
        SELF_SERVICE_RESTRICTED_PERMS.has(context.requiredPermission)
      ) {
        return {
          allowed: true,
          requiresApproval: true,
          approvalOperationType:
            context.requiredPermission === 'pos.price.override'
              ? 'PRICE_OVERRIDE'
              : context.requiredPermission.startsWith('pos.return')
                ? 'REFUND_OVERRIDE'
                : 'MANUAL_DISCOUNT',
          reason: 'Self-service terminal requires supervisor PIN override for privileged operation',
        }
      }

      if (context.requireAssignedToTerminal !== false && !(await isAdminBypassAllowed())) {
        const now = new Date()
        const assignment = await prisma.posTerminalEmployee.findFirst({
          where: {
            companyId: cid,
            posTerminalId: terminal.id,
            employeeId: empId,
            isActive: true,
            validFrom: { lte: now },
            OR: [{ validUntil: null }, { validUntil: { gt: now } }],
          },
          select: { id: true },
        })

        if (!assignment) {
          return {
            allowed: false,
            reason: `Employee ${empId.toString()} does not have an active assignment for terminal ${terminal.id}`,
            requiresApproval: false,
          }
        }
      }

      // 3. Warehouse check against PosTerminalWarehouse allowlist when explicitly requested
      if (context.warehouseId !== undefined && context.warehouseId !== null) {
        const whId = BigInt(String(context.warehouseId))
        const allowedRows = await prisma.posTerminalWarehouse.findMany({
          where: {
            companyId: cid,
            posTerminalId: terminal.id,
            isActive: true,
          },
          select: { warehouseId: true, isDefault: true, canSell: true },
        })

        if (allowedRows.length > 0) {
          const match = allowedRows.find((r) => r.warehouseId === whId && r.canSell)
          if (!match) {
            return {
              allowed: false,
              reason: `Warehouse ${whId.toString()} is not authorized for this POS terminal`,
              requiresApproval: false,
            }
          }
          if (
            !match.isDefault &&
            terminal.warehouseSelectionPolicy === 'DEFAULT_ONLY' &&
            !(await isAdminBypassAllowed())
          ) {
            return {
              allowed: false,
              reason: 'Terminal warehouse policy restricts fulfillment to the default warehouse',
              requiresApproval: false,
            }
          }
          if (
            !match.isDefault &&
            terminal.warehouseSelectionPolicy === 'REQUIRE_APPROVAL_NON_DEFAULT' &&
            !(await isAdminBypassAllowed())
          ) {
            return {
              allowed: true,
              requiresApproval: true,
              approvalOperationType: 'STOCK_OVERRIDE',
              reason: 'Non-default warehouse selection requires supervisor approval',
            }
          }
        } else if (terminal.assignedWarehouseId !== whId) {
          return {
            allowed: false,
            reason: `Warehouse ${whId.toString()} does not match terminal default warehouse`,
            requiresApproval: false,
          }
        }
      }
    }

    // 4. Evaluate discount & refund thresholds from hierarchical settings
    const shouldLookupThresholds = !(
      context.skipThresholdLookup === true &&
      context.requestedDiscountPercent === undefined &&
      context.requestedRefundAmount === undefined
    )
    const [discountCapSetting, refundCapSetting] = shouldLookupThresholds
      ? await Promise.all([
          this.resolveNumericSetting(cid, 'CHECKOUT', 'max_cashier_discount_percent', terminal),
          this.resolveNumericSetting(cid, 'GENERAL', 'max_cashier_refund_amount', terminal),
        ])
      : [null, null]

    let requiresApproval = false
    let approvalOperationType: PosApprovalOperationType | undefined

    if (
      context.requestedDiscountPercent !== undefined &&
      discountCapSetting !== null &&
      context.requestedDiscountPercent > discountCapSetting
    ) {
      const hasDiscountOverride = await authorizeOperation({
        employeeId: empId.toString(),
        requiredPermission: 'pos.discount.override',
        branchId: branchIdStr,
      })
      if (!hasDiscountOverride.allowed) {
        requiresApproval = true
        approvalOperationType = 'MANUAL_DISCOUNT'
      }
    }

    if (
      context.requestedRefundAmount !== undefined &&
      refundCapSetting !== null &&
      context.requestedRefundAmount > refundCapSetting
    ) {
      const hasReturnOverride = await authorizeOperation({
        employeeId: empId.toString(),
        requiredPermission: 'pos.return.override',
        branchId: branchIdStr,
      })
      if (!hasReturnOverride.allowed) {
        requiresApproval = true
        approvalOperationType = 'REFUND_OVERRIDE'
      }
    }

    return {
      allowed: true,
      requiresApproval,
      approvalOperationType,
      effectiveMaxDiscountPercent: discountCapSetting,
      effectiveMaxRefundAmount: refundCapSetting,
    }
  }

  async assertAccess(
    context: PosAuthorizationContext
  ): Promise<PosAbacEvaluationResult> {
    const result = await this.evaluate(context)
    if (!result.allowed) {
      throw new PosAuthorizationError(result.reason ?? 'Unauthorized POS action', 'RBAC_DENIED')
    }
    return result
  }

  /**
   * Enforces Separation of Duties on POS approvals/overrides/variances:
   * requester cannot approve their own action.
   */
  assertSeparationOfDuties(
    requestedByEmployeeId: string | bigint,
    approverEmployeeId: string | bigint,
    contextLabel = 'POS override'
  ): void {
    if (String(requestedByEmployeeId) === String(approverEmployeeId)) {
      throw new PosAuthorizationError(
        `Separation of duties violation: requester cannot self-approve ${contextLabel}`,
        'SELF_APPROVAL_FORBIDDEN'
      )
    }
  }

  private async resolveNumericSetting(
    companyId: bigint,
    group: 'GENERAL' | 'CHECKOUT' | 'PAYMENT' | 'INVENTORY' | 'REGISTER' | 'RECEIPT' | 'OFFLINE',
    key: string,
    terminal: { id: string; branchId: bigint; storeId: string } | null
  ): Promise<number | null> {
    const rows = await prisma.posSetting.findMany({
      where: {
        companyId,
        settingGroup: group,
        settingKey: key,
      },
    })

    if (rows.length === 0) return null

    // Resolution order: TERMINAL -> STORE -> BRANCH -> COMPANY
    const chosen =
      (terminal && rows.find((r) => r.scopeType === 'TERMINAL' && r.posTerminalId === terminal.id)) ||
      (terminal && rows.find((r) => r.scopeType === 'STORE' && r.storeId === terminal.storeId)) ||
      (terminal && rows.find((r) => r.scopeType === 'BRANCH' && r.branchId === terminal.branchId)) ||
      rows.find((r) => r.scopeType === 'COMPANY')

    if (!chosen) return null
    const val = Number(chosen.settingValue)
    return Number.isFinite(val) ? val : null
  }
}

export const posAuthorizationService = new PosAuthorizationService()
