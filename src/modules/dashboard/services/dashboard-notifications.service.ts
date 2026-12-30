/**
 * Dashboard Notifications Service (Server-Only)
 * Feature: 021-company-dashboard-api (T125)
 * Enforces recipient ownership, target_permission_key, branch scope, per-employee receipts,
 * and immutable security audit logging on acknowledge.
 * @module modules/dashboard/services/dashboard-notifications.service
 */

import { logSecurityEvent } from '@/modules/rbac/services/audit.server'
import { dashboardNotificationsRepository } from '../repositories/dashboard-notifications.repository'
import type {
  DashboardNotificationDTO,
  DashboardPermissionKey,
  DashboardRequestContext,
} from '../types/dashboard.types'
import {
  DashboardForbiddenError,
  DashboardNotFoundError,
} from '../utils/dashboard-errors'

export class DashboardNotificationsService {
  private assertNotificationAccessible(
    ctx: DashboardRequestContext,
    row: NonNullable<Awaited<ReturnType<typeof dashboardNotificationsRepository.findByIdRaw>>>,
  ): void {
    const empId = BigInt(ctx.auth.employeeId)
    const companyId = BigInt(ctx.auth.companyId)

    if (row.company_id !== companyId) {
      throw new DashboardForbiddenError('Notification belongs to another company')
    }

    if (row.recipient_employee_id !== null) {
      if (row.recipient_employee_id !== empId) {
        throw new DashboardForbiddenError(
          'You are not authorized to access another employee’s personal notification',
        )
      }
      return
    }

    // Broadcast notification: verify target permission & branch scope
    if (
      row.target_permission_key &&
      !ctx.scope.isSuperAdmin &&
      !ctx.hasPermission(row.target_permission_key as DashboardPermissionKey)
    ) {
      throw new DashboardForbiddenError(
        'You lack the target permission required for this notification',
      )
    }

    if (row.branch_id !== null && !ctx.scope.isUnrestricted) {
      const allowed = ctx.scope.allowedBranchIds.some((id) => id === row.branch_id)
      if (!allowed) {
        throw new DashboardForbiddenError(
          'Notification belongs to a branch outside your authorized scope',
        )
      }
    }
  }

  async getSummary(ctx: DashboardRequestContext) {
    return dashboardNotificationsRepository.getSummary(ctx)
  }

  async listNotifications(
    ctx: DashboardRequestContext,
    mode: 'ALL' | 'UNREAD' | 'CRITICAL',
  ) {
    return dashboardNotificationsRepository.listNotifications(ctx, mode)
  }

  async getById(
    ctx: DashboardRequestContext,
    notificationId: string,
  ): Promise<DashboardNotificationDTO> {
    const row = await dashboardNotificationsRepository.findByIdRaw(
      notificationId,
      BigInt(ctx.auth.employeeId),
    )
    if (!row) {
      throw new DashboardNotFoundError('Notification not found')
    }
    this.assertNotificationAccessible(ctx, row)

    return {
      id: row.id,
      severity: row.severity,
      event_type: row.event_type,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      title_en: row.title_en,
      title_ar: row.title_ar,
      body_en: row.body_en,
      body_ar: row.body_ar,
      action_url: row.action_url,
      branch_id: row.branch_id ? row.branch_id.toString() : null,
      is_read: row.eff_read,
      read_at: row.eff_read_at ? row.eff_read_at.toISOString() : null,
      acknowledged_at: row.acknowledged_at
        ? row.acknowledged_at.toISOString()
        : null,
      created_at: row.created_at.toISOString(),
    }
  }

  async markRead(ctx: DashboardRequestContext, notificationId: string) {
    const empId = BigInt(ctx.auth.employeeId)
    const row = await dashboardNotificationsRepository.findByIdRaw(
      notificationId,
      empId,
    )
    if (!row) {
      throw new DashboardNotFoundError('Notification not found')
    }
    this.assertNotificationAccessible(ctx, row)

    const readAt = await dashboardNotificationsRepository.markRead(
      notificationId,
      empId,
      row.recipient_employee_id === empId,
    )
    return { id: notificationId, is_read: true, read_at: readAt }
  }

  async acknowledge(ctx: DashboardRequestContext, notificationId: string) {
    const empId = BigInt(ctx.auth.employeeId)
    const row = await dashboardNotificationsRepository.findByIdRaw(
      notificationId,
      empId,
    )
    if (!row) {
      throw new DashboardNotFoundError('Notification not found')
    }
    this.assertNotificationAccessible(ctx, row)

    const acknowledgedAt = await dashboardNotificationsRepository.markAcknowledged(
      notificationId,
      empId,
      row.recipient_employee_id === empId,
    )

    await logSecurityEvent({
      actorAuthId: ctx.auth.authUserId,
      actorEmployeeId: ctx.auth.employeeId,
      eventType: 'NOTIFICATION_ACKNOWLEDGED',
      targetEntityType: 'NOTIFICATION',
      targetEntityId: notificationId,
      newValues: {
        acknowledged_at: acknowledgedAt,
        event_type: row.event_type,
        entity_type: row.entity_type,
        entity_id: row.entity_id,
      },
      reason: 'Dashboard user acknowledged actionable notification',
    })

    return {
      id: notificationId,
      is_read: true,
      acknowledged_at: acknowledgedAt,
    }
  }

  async markAllRead(ctx: DashboardRequestContext) {
    const updatedCount = await dashboardNotificationsRepository.markAllRead(ctx)
    return { marked_read_count: updatedCount }
  }
}

export const dashboardNotificationsService = new DashboardNotificationsService()
