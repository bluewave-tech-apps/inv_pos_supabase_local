/**
 * Customer Management Fail-Closed RBAC, Scope & Maker-Checker Service
 * Feature: 018-customer-management (T015)
 */

import { prisma } from '@/lib/db/prisma';
import { evaluateEffectivePermission } from '@/modules/rbac/schemas/override.schema';

export type CustomerAuthErrorCode =
  | 'UNAUTHORIZED'
  | 'EMPLOYEE_INACTIVE'
  | 'COMPANY_MISMATCH'
  | 'RBAC_DENIED'
  | 'SCOPE_DENIED'
  | 'SELF_APPROVAL_FORBIDDEN';

export class CustomerAuthError extends Error {
  public readonly status: number;

  constructor(
    message: string,
    public readonly code: CustomerAuthErrorCode = 'RBAC_DENIED'
  ) {
    super(message);
    this.name = 'CustomerAuthError';
    this.status = code === 'UNAUTHORIZED' ? 401 : 403;
  }
}

export interface CustomerAuthContext {
  companyId: string | bigint;
  employeeId?: string | bigint | null;
  requiredPermission: string;
  branchId?: string | bigint | null;
  warehouseId?: string | bigint | null;
}

export interface CustomerAccessEvaluation {
  allowed: boolean;
  code?: CustomerAuthErrorCode;
  reason: string;
  isSuperAdmin: boolean;
  isCompanyWide: boolean;
  allowedBranchIds: bigint[];
  allowedWarehouseIds: bigint[];
  effectivePermissions: Set<string>;
}

/**
 * Legacy compatibility aliases: only non-sensitive baseline permissions
 * map from legacy `customers.customer.view` / `customers.customer.manage`.
 * Sensitive permissions (credit, merge, settings, audit, documents, duplicate override)
 * ALWAYS require their explicit granular key.
 */
const LEGACY_PERMISSION_ALIASES: Record<string, string[]> = {
  'customers.view': ['customers.customer.view', 'customers.pos.select', 'pos.customer.select'],
  'customers.pos.select': ['customers.customer.view', 'customers.view', 'pos.customer.select'],
  'customers.pos.quick_create': ['customers.create', 'pos.customer.quick_create'],
  'customers.create': ['customers.customer.manage', 'customers.pos.quick_create', 'pos.customer.quick_create'],
  'customers.update': ['customers.customer.manage'],
  'customers.groups.view': ['customers.customer.view', 'customers.view'],
  'customers.tags.view': ['customers.customer.view', 'customers.view'],
  'customers.tags.manage': ['customers.customer.manage'],
  'customers.addresses.view': ['customers.customer.view', 'customers.view'],
  'customers.addresses.manage': ['customers.customer.manage'],
  'customers.contacts.view': ['customers.customer.view', 'customers.view'],
  'customers.contacts.manage': ['customers.customer.manage'],
  'customers.notes.view': ['customers.customer.view', 'customers.view'],
  'customers.notes.manage': ['customers.customer.manage'],
  'customers.history.view': ['customers.customer.view', 'customers.view'],
  'customers.credit.view': ['sales.credit.view'],
};

export class CustomerAuthService {
  async evaluate(context: CustomerAuthContext): Promise<CustomerAccessEvaluation> {
    const cid = BigInt(String(context.companyId));

    if (
      context.employeeId === undefined ||
      context.employeeId === null ||
      String(context.employeeId).trim() === ''
    ) {
      return {
        allowed: false,
        code: 'UNAUTHORIZED',
        reason: 'Authentication required: active employee context is missing.',
        isSuperAdmin: false,
        isCompanyWide: false,
        allowedBranchIds: [],
        allowedWarehouseIds: [],
        effectivePermissions: new Set(),
      };
    }

    const empId = BigInt(String(context.employeeId));
    const employee = await prisma.employee.findUnique({
      where: { id: empId },
      select: {
        id: true,
        status: true,
        primaryBranch: { select: { companyId: true } },
      },
    });

    if (!employee || employee.status !== 'ACTIVE') {
      return {
        allowed: false,
        code: 'EMPLOYEE_INACTIVE',
        reason: 'Employee is missing or not in ACTIVE status.',
        isSuperAdmin: false,
        isCompanyWide: false,
        allowedBranchIds: [],
        allowedWarehouseIds: [],
        effectivePermissions: new Set(),
      };
    }

    if (employee.primaryBranch.companyId !== cid) {
      return {
        allowed: false,
        code: 'COMPANY_MISMATCH',
        reason: 'Employee does not belong to the active company scope.',
        isSuperAdmin: false,
        isCompanyWide: false,
        allowedBranchIds: [],
        allowedWarehouseIds: [],
        effectivePermissions: new Set(),
      };
    }

    const now = new Date();
    const [assignments, overrides] = await Promise.all([
      prisma.employeeRoleAssignment.findMany({
        where: {
          employeeId: empId,
          status: 'ACTIVE',
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
          role: { isActive: true },
        },
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
          scopes: true,
        },
      }),
      prisma.userPermissionOverride.findMany({
        where: {
          employeeId: empId,
          status: 'ACTIVE',
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        },
        include: { permission: true },
      }),
    ]);

    const requestedBranchId =
      context.branchId !== undefined && context.branchId !== null
        ? BigInt(String(context.branchId))
        : null;
    const requestedWarehouseId =
      context.warehouseId !== undefined && context.warehouseId !== null
        ? BigInt(String(context.warehouseId))
        : null;

    let isCompanyWide = false;
    const allowedBranchIdsSet = new Set<bigint>();
    const allowedWarehouseIdsSet = new Set<bigint>();
    const matchingRolePermissions: string[] = [];

    const isSuperAdmin = assignments.some(
      (a) =>
        a.role.key === 'super_admin' ||
        a.role.rolePermissions.some(
          (rp) => rp.permission.key === '*' || rp.permission.key === 'system.super_admin'
        )
    );

    if (isSuperAdmin) {
      isCompanyWide = true;
    }

    for (const a of assignments) {
      if (a.scopeType === 'COMPANY') {
        isCompanyWide = true;
        for (const rp of a.role.rolePermissions) {
          if (rp.permission.isActive) {
            matchingRolePermissions.push(rp.permission.key);
          }
        }
        continue;
      }

      if (a.scopeType === 'BRANCH') {
        for (const s of a.scopes) {
          if (s.branchId) allowedBranchIdsSet.add(s.branchId);
        }
        const scopeMatches = requestedBranchId
          ? a.scopes.some((s) => s.branchId === requestedBranchId)
          : !requestedWarehouseId;
        if (scopeMatches) {
          for (const rp of a.role.rolePermissions) {
            if (rp.permission.isActive) {
              matchingRolePermissions.push(rp.permission.key);
            }
          }
        }
        continue;
      }

      if (a.scopeType === 'WAREHOUSE') {
        for (const s of a.scopes) {
          if (s.warehouseId) allowedWarehouseIdsSet.add(s.warehouseId);
        }
        const scopeMatches = requestedWarehouseId
          ? a.scopes.some((s) => s.warehouseId === requestedWarehouseId)
          : !requestedBranchId;
        if (scopeMatches) {
          for (const rp of a.role.rolePermissions) {
            if (rp.permission.isActive) {
              matchingRolePermissions.push(rp.permission.key);
            }
          }
        }
      }
    }

    const candidateKeys = [
      context.requiredPermission,
      ...(LEGACY_PERMISSION_ALIASES[context.requiredPermission] ?? []),
    ];

    const overrideEntities = overrides.map((o) => ({
      permissionKey: o.permission.key,
      effect: o.effect as 'GRANT' | 'DENY',
      status: o.status as 'ACTIVE' | 'REVOKED',
      scopeType: (o.scopeType as 'COMPANY' | 'BRANCH' | 'WAREHOUSE' | null) ?? null,
      branchId: o.branchId ? o.branchId.toString() : null,
      warehouseId: o.warehouseId ? o.warehouseId.toString() : null,
      effectiveFrom: o.effectiveFrom,
      effectiveTo: o.effectiveTo,
    }));

    // Explicit DENY on the primary required permission always blocks regardless of aliases
    const primaryEval = evaluateEffectivePermission({
      targetPermission: context.requiredPermission,
      roleGrantedPermissions: matchingRolePermissions,
      overrides: overrideEntities,
      isSuperAdmin,
      context: {
        branchId: requestedBranchId ? requestedBranchId.toString() : null,
        warehouseId: requestedWarehouseId ? requestedWarehouseId.toString() : null,
        now,
      },
    });

    if (primaryEval.matchedOverride?.effect === 'DENY') {
      return {
        allowed: false,
        code: 'RBAC_DENIED',
        reason: primaryEval.decisionTrace,
        isSuperAdmin,
        isCompanyWide,
        allowedBranchIds: Array.from(allowedBranchIdsSet),
        allowedWarehouseIds: Array.from(allowedWarehouseIdsSet),
        effectivePermissions: new Set(matchingRolePermissions),
      };
    }

    let allowedEval = primaryEval.allowed ? primaryEval : null;
    if (!allowedEval) {
      for (const alias of candidateKeys.slice(1)) {
        const aliasEval = evaluateEffectivePermission({
          targetPermission: alias,
          roleGrantedPermissions: matchingRolePermissions,
          overrides: overrideEntities,
          isSuperAdmin,
          context: {
            branchId: requestedBranchId ? requestedBranchId.toString() : null,
            warehouseId: requestedWarehouseId ? requestedWarehouseId.toString() : null,
            now,
          },
        });
        if (aliasEval.allowed) {
          allowedEval = aliasEval;
          break;
        }
      }
    }

    if (!allowedEval) {
      return {
        allowed: false,
        code: requestedBranchId || requestedWarehouseId ? 'SCOPE_DENIED' : 'RBAC_DENIED',
        reason: primaryEval.decisionTrace,
        isSuperAdmin,
        isCompanyWide,
        allowedBranchIds: Array.from(allowedBranchIdsSet),
        allowedWarehouseIds: Array.from(allowedWarehouseIdsSet),
        effectivePermissions: new Set(matchingRolePermissions),
      };
    }

    return {
      allowed: true,
      reason: allowedEval.decisionTrace,
      isSuperAdmin,
      isCompanyWide,
      allowedBranchIds: Array.from(allowedBranchIdsSet),
      allowedWarehouseIds: Array.from(allowedWarehouseIdsSet),
      effectivePermissions: new Set(matchingRolePermissions),
    };
  }

  async assertAuthorized(context: CustomerAuthContext): Promise<CustomerAccessEvaluation> {
    const result = await this.evaluate(context);
    if (!result.allowed) {
      throw new CustomerAuthError(result.reason, result.code ?? 'RBAC_DENIED');
    }
    return result;
  }

  /**
   * Checks whether an employee holds a specific permission without throwing.
   */
  async hasPermission(
    companyId: string | bigint,
    employeeId: string | bigint | null | undefined,
    permission: string
  ): Promise<boolean> {
    const res = await this.evaluate({
      companyId,
      employeeId,
      requiredPermission: permission,
    });
    return res.allowed;
  }

  /**
   * Enforces Maker-Checker separation: requester cannot approve/reject their own request.
   */
  assertNotSelfApproval(
    requestedByEmployeeId: bigint | string | null | undefined,
    approverEmployeeId: bigint | string,
    entityLabel = 'credit limit change'
  ): void {
    if (
      requestedByEmployeeId !== null &&
      requestedByEmployeeId !== undefined &&
      BigInt(String(requestedByEmployeeId)) === BigInt(String(approverEmployeeId))
    ) {
      throw new CustomerAuthError(
        `Maker-checker violation: requester cannot self-approve ${entityLabel}.`,
        'SELF_APPROVAL_FORBIDDEN'
      );
    }
  }
}

export const customerAuthService = new CustomerAuthService();
