/**
 * PostgreSQL Repository for Dashboard Notifications & Per-Employee Receipts
 * Feature: 021-company-dashboard-api (T124)
 * @module modules/dashboard/repositories/dashboard-notifications.repository
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type {
  DashboardNotificationDTO,
  DashboardRequestContext,
} from '../types/dashboard.types'

export interface RawNotificationRecord {
  id: string
  company_id: bigint
  branch_id: bigint | null
  recipient_employee_id: bigint | null
  target_permission_key: string | null
  severity: string
  event_type: string
  entity_type: string
  entity_id: string
  title_en: string
  title_ar: string
  body_en: string
  body_ar: string
  action_url: string | null
  effective_is_read: boolean
  effective_read_at: Date | null
  acknowledged_at: Date | null
  created_at: Date
}

export class DashboardNotificationsRepository {
  private buildAccessibilitySql(ctx: DashboardRequestContext): Prisma.Sql {
    const empId = BigInt(ctx.auth.employeeId)
    const companyId = BigInt(ctx.auth.companyId)
    const permList = Array.from(ctx.effectivePermissions)

    const branchScopeClause =
      ctx.requestedFilters.branchId !== null
        ? Prisma.sql`(n.branch_id IS NULL OR n.branch_id = ${ctx.requestedFilters.branchId})`
        : ctx.scope.isUnrestricted
          ? Prisma.sql`1 = 1`
          : ctx.scope.allowedBranchIds.length > 0
            ? Prisma.sql`(n.branch_id IS NULL OR n.branch_id IN (${Prisma.join(ctx.scope.allowedBranchIds)}))`
            : Prisma.sql`n.branch_id IS NULL`

    const permClause =
      ctx.scope.isSuperAdmin || permList.includes('*')
        ? Prisma.sql`1 = 1`
        : permList.length > 0
          ? Prisma.sql`(n.target_permission_key IS NULL OR n.target_permission_key IN (${Prisma.join(permList)}))`
          : Prisma.sql`n.target_permission_key IS NULL`

    return Prisma.sql`
      n.company_id = ${companyId}
      AND (
        n.recipient_employee_id = ${empId}
        OR (
          n.recipient_employee_id IS NULL
          AND ${branchScopeClause}
          AND ${permClause}
        )
      )
    `
  }

  async getSummary(ctx: DashboardRequestContext) {
    const empId = BigInt(ctx.auth.employeeId)
    const accessSql = this.buildAccessibilitySql(ctx)

    const rows = await prisma.$queryRaw<
      Array<{
        total_accessible: bigint
        unread_count: bigint
        critical_count: bigint
        unacknowledged_count: bigint
      }>
    >(Prisma.sql`
      WITH scoped AS (
        SELECT
          n.id,
          n.severity,
          COALESCE(r.is_read, CASE WHEN n.recipient_employee_id = ${empId} THEN n.is_read ELSE FALSE END) AS eff_read,
          r.acknowledged_at
        FROM app_notifications n
        LEFT JOIN app_notification_receipts r
          ON r.notification_id = n.id
          AND r.employee_id = ${empId}
        WHERE ${accessSql}
      )
      SELECT
        COUNT(*)::bigint AS total_accessible,
        COUNT(*) FILTER (WHERE eff_read = FALSE)::bigint AS unread_count,
        COUNT(*) FILTER (WHERE UPPER(severity) = 'CRITICAL')::bigint AS critical_count,
        COUNT(*) FILTER (WHERE acknowledged_at IS NULL)::bigint AS unacknowledged_count
      FROM scoped
    `)

    const r = rows[0]
    return {
      total_accessible: Number(r?.total_accessible ?? 0),
      unread_count: Number(r?.unread_count ?? 0),
      critical_count: Number(r?.critical_count ?? 0),
      unacknowledged_count: Number(r?.unacknowledged_count ?? 0),
    }
  }

  async listNotifications(
    ctx: DashboardRequestContext,
    mode: 'ALL' | 'UNREAD' | 'CRITICAL',
  ): Promise<{ total: number; items: DashboardNotificationDTO[] }> {
    const empId = BigInt(ctx.auth.employeeId)
    const accessSql = this.buildAccessibilitySql(ctx)
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const modeFilter =
      mode === 'UNREAD'
        ? Prisma.sql`AND eff_read = FALSE`
        : mode === 'CRITICAL'
          ? Prisma.sql`AND UPPER(severity) = 'CRITICAL'`
          : Prisma.sql``

    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (title_en ILIKE ${`%${ctx.requestedFilters.search}%`} OR title_ar ILIKE ${`%${ctx.requestedFilters.search}%`} OR body_en ILIKE ${`%${ctx.requestedFilters.search}%`} OR body_ar ILIKE ${`%${ctx.requestedFilters.search}%`} OR event_type ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    const rows = await prisma.$queryRaw<
      Array<RawNotificationRecord & { eff_read: boolean; eff_read_at: Date | null; total_count: bigint }>
    >(Prisma.sql`
      WITH scoped AS (
        SELECT
          n.id::text AS id,
          n.company_id,
          n.branch_id,
          n.recipient_employee_id,
          n.target_permission_key,
          n.severity,
          n.event_type,
          n.entity_type,
          n.entity_id,
          n.title_en,
          n.title_ar,
          n.body_en,
          n.body_ar,
          n.action_url,
          COALESCE(r.is_read, CASE WHEN n.recipient_employee_id = ${empId} THEN n.is_read ELSE FALSE END) AS eff_read,
          COALESCE(r.read_at, CASE WHEN n.recipient_employee_id = ${empId} THEN n.read_at ELSE NULL END) AS eff_read_at,
          r.acknowledged_at,
          n.created_at
        FROM app_notifications n
        LEFT JOIN app_notification_receipts r
          ON r.notification_id = n.id
          AND r.employee_id = ${empId}
        WHERE ${accessSql}
      ),
      filtered AS (
        SELECT *, COUNT(*) OVER()::bigint AS total_count
        FROM scoped
        WHERE 1 = 1
        ${modeFilter}
        ${searchCond}
      )
      SELECT *
      FROM filtered
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        id: r.id,
        severity: r.severity,
        event_type: r.event_type,
        entity_type: r.entity_type,
        entity_id: r.entity_id,
        title_en: r.title_en,
        title_ar: r.title_ar,
        body_en: r.body_en,
        body_ar: r.body_ar,
        action_url: r.action_url,
        branch_id: r.branch_id ? r.branch_id.toString() : null,
        is_read: r.eff_read,
        read_at: r.eff_read_at ? r.eff_read_at.toISOString() : null,
        acknowledged_at: r.acknowledged_at ? r.acknowledged_at.toISOString() : null,
        created_at: r.created_at.toISOString(),
      })),
    }
  }

  async findByIdRaw(notificationId: string, employeeId: bigint) {
    const rows = await prisma.$queryRaw<
      Array<RawNotificationRecord & { eff_read: boolean; eff_read_at: Date | null }>
    >(Prisma.sql`
      SELECT
        n.id::text AS id,
        n.company_id,
        n.branch_id,
        n.recipient_employee_id,
        n.target_permission_key,
        n.severity,
        n.event_type,
        n.entity_type,
        n.entity_id,
        n.title_en,
        n.title_ar,
        n.body_en,
        n.body_ar,
        n.action_url,
        COALESCE(r.is_read, CASE WHEN n.recipient_employee_id = ${employeeId} THEN n.is_read ELSE FALSE END) AS eff_read,
        COALESCE(r.read_at, CASE WHEN n.recipient_employee_id = ${employeeId} THEN n.read_at ELSE NULL END) AS eff_read_at,
        r.acknowledged_at,
        n.created_at
      FROM app_notifications n
      LEFT JOIN app_notification_receipts r
        ON r.notification_id = n.id
        AND r.employee_id = ${employeeId}
      WHERE n.id = ${notificationId}::uuid
      LIMIT 1
    `)
    return rows[0] ?? null
  }

  async markRead(notificationId: string, employeeId: bigint, isDirectRecipient: boolean) {
    const now = new Date()
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO app_notification_receipts (notification_id, employee_id, is_read, read_at, created_at, updated_at)
        VALUES (${notificationId}::uuid, ${employeeId}, TRUE, ${now}, ${now}, ${now})
        ON CONFLICT (notification_id, employee_id)
        DO UPDATE SET
          is_read = TRUE,
          read_at = COALESCE(app_notification_receipts.read_at, ${now}),
          updated_at = ${now}
      `
      if (isDirectRecipient) {
        await tx.$executeRaw`
          UPDATE app_notifications
          SET is_read = TRUE, read_at = COALESCE(read_at, ${now})
          WHERE id = ${notificationId}::uuid AND recipient_employee_id = ${employeeId}
        `
      }
    })
    return now.toISOString()
  }

  async markAcknowledged(notificationId: string, employeeId: bigint, isDirectRecipient: boolean) {
    const now = new Date()
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO app_notification_receipts (notification_id, employee_id, is_read, read_at, acknowledged_at, created_at, updated_at)
        VALUES (${notificationId}::uuid, ${employeeId}, TRUE, ${now}, ${now}, ${now}, ${now})
        ON CONFLICT (notification_id, employee_id)
        DO UPDATE SET
          is_read = TRUE,
          read_at = COALESCE(app_notification_receipts.read_at, ${now}),
          acknowledged_at = COALESCE(app_notification_receipts.acknowledged_at, ${now}),
          updated_at = ${now}
      `
      if (isDirectRecipient) {
        await tx.$executeRaw`
          UPDATE app_notifications
          SET is_read = TRUE, read_at = COALESCE(read_at, ${now})
          WHERE id = ${notificationId}::uuid AND recipient_employee_id = ${employeeId}
        `
      }
    })
    return now.toISOString()
  }

  async markAllRead(ctx: DashboardRequestContext): Promise<number> {
    const empId = BigInt(ctx.auth.employeeId)
    const accessSql = this.buildAccessibilitySql(ctx)
    const now = new Date()

    const count = await prisma.$transaction(async (tx) => {
      const inserted = await tx.$executeRaw(Prisma.sql`
        INSERT INTO app_notification_receipts (notification_id, employee_id, is_read, read_at, created_at, updated_at)
        SELECT n.id, ${empId}, TRUE, ${now}, ${now}, ${now}
        FROM app_notifications n
        LEFT JOIN app_notification_receipts r
          ON r.notification_id = n.id AND r.employee_id = ${empId}
        WHERE ${accessSql}
          AND COALESCE(r.is_read, CASE WHEN n.recipient_employee_id = ${empId} THEN n.is_read ELSE FALSE END) = FALSE
        ON CONFLICT (notification_id, employee_id)
        DO UPDATE SET
          is_read = TRUE,
          read_at = COALESCE(app_notification_receipts.read_at, ${now}),
          updated_at = ${now}
      `)

      await tx.$executeRaw(Prisma.sql`
        UPDATE app_notifications
        SET is_read = TRUE, read_at = COALESCE(read_at, ${now})
        WHERE company_id = ${BigInt(ctx.auth.companyId)}
          AND recipient_employee_id = ${empId}
          AND is_read = FALSE
      `)

      return Number(inserted)
    })

    return count
  }
}

export const dashboardNotificationsRepository =
  new DashboardNotificationsRepository()
