/**
 * ABAC Warehouse Scope & Cost Visibility Guard for Inventory Transfers
 * Feature: 011-inventory-transfers (US11: T077)
 */

export interface TransferActorContext {
  companyId: string | bigint;
  employeeId: string | bigint;
  /**
   * Warehouses the employee is authorized to operate on.
   * Empty or undefined when isSuperAdmin / hasCompanyWideScope is true.
   */
  authorizedWarehouseIds?: Array<string | bigint>;
  hasCompanyWideScope?: boolean;
  /**
   * Explicit permission to view financial unit costs and total transfer valuations
   * (`transfers.cost.view`).
   */
  canViewCost?: boolean;
  permissions?: string[];
}

export class TransferScopeGuard {
  /**
   * Verifies that the actor has ABAC authorization over the specified warehouse
   * (either source or destination depending on operation).
   */
  assertWarehouseAccess(
    actor: TransferActorContext,
    warehouseId: string | bigint,
    operationLabel: string
  ): void {
    if (actor.hasCompanyWideScope) {
      return;
    }

    const allowed = (actor.authorizedWarehouseIds ?? []).map((id) => BigInt(id));
    const target = BigInt(warehouseId);

    if (!allowed.some((id) => id === target)) {
      throw new Error(
        `ABAC Warehouse Scope Denied: Employee #${actor.employeeId.toString()} is not authorized for ${operationLabel} on warehouse #${target.toString()}.`
      );
    }
  }

  /**
   * Verifies that the actor is authorized for at least the source OR destination warehouse
   * when viewing a transfer.
   */
  assertTransferReadAccess(
    actor: TransferActorContext,
    sourceWarehouseId: string | bigint,
    destinationWarehouseId: string | bigint
  ): void {
    if (actor.hasCompanyWideScope) {
      return;
    }

    const allowed = (actor.authorizedWarehouseIds ?? []).map((id) => BigInt(id));
    const src = BigInt(sourceWarehouseId);
    const dst = BigInt(destinationWarehouseId);

    if (!allowed.some((id) => id === src || id === dst)) {
      throw new Error(
        `ABAC Warehouse Scope Denied: Employee #${actor.employeeId.toString()} cannot view transfers outside assigned warehouses.`
      );
    }
  }

  /**
   * Determines whether the actor is permitted to view unit cost & total financial valuation.
   */
  canViewTransferCosts(actor: TransferActorContext): boolean {
    if (actor.canViewCost !== undefined) {
      return actor.canViewCost;
    }
    if (actor.permissions && actor.permissions.includes('transfers.cost.view')) {
      return true;
    }
    return false;
  }

  /**
   * Redacts `unitCost` and `totalValuation` fields from transfer items or report rows
   * when the actor lacks `transfers.cost.view`.
   */
  maskCostFields<T extends Record<string, any>>(
    record: T,
    canViewCost: boolean
  ): T {
    if (canViewCost) {
      return record;
    }
    const clone: Record<string, any> = { ...record };
    if ('unitCost' in clone) clone.unitCost = null;
    if ('totalValuation' in clone) clone.totalValuation = null;
    if ('inTransitValuation' in clone) clone.inTransitValuation = null;
    if (Array.isArray(clone.items)) {
      clone.items = clone.items.map((item: any) => ({
        ...item,
        unitCost: null,
        totalValuation: null,
      }));
    }
    return clone as T;
  }
}

export const transferScopeGuard = new TransferScopeGuard();

