/**
 * Audited Platform Support Access Session Service (Phase 9)
 *
 * Issues and verifies HMAC-SHA256 signed HttpOnly cookies backed by
 * `bluewave_core.tenant_support_sessions` and `bluewave_core.platform_audit_logs`.
 * Never trusts an unsigned client cookie or raw tenant header.
 *
 * @module modules/tenant-context/services/support-session.server
 */

import crypto from 'node:crypto'
import { getRequest, setCookie, deleteCookie } from '@tanstack/react-start/server'
import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import { invalidateTenantContextByUser } from './tenant-context-cache.server'

export const SUPPORT_SESSION_COOKIE_NAME = 'bw_support_session'
const DEFAULT_TTL_MINUTES = 30

let supportFallbackWarned = false

function getSigningSecret(): string {
  const dedicated = process.env.SUPPORT_SESSION_SECRET?.trim()
  if (dedicated) {
    if (process.env.NODE_ENV === 'production' && dedicated.length < 32) {
      throw new Error('SUPPORT_SESSION_SECRET must be at least 32 characters in production.')
    }
    return crypto.createHash('sha256').update(`bw-support:${dedicated}`).digest('hex')
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('SUPPORT_SESSION_SECRET must be configured in production.')
  }

  const devFallback = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!devFallback) {
    throw new Error('SUPPORT_SESSION_SECRET is not configured.')
  }
  if (!supportFallbackWarned) {
    supportFallbackWarned = true
    console.warn(
      '[support-session] SUPPORT_SESSION_SECRET is unset; falling back to derived key in non-production environment.',
    )
  }
  return crypto.createHash('sha256').update(`bw-support-dev:${devFallback}`).digest('hex')
}

function signSessionId(sessionId: string): string {
  const hmac = crypto
    .createHmac('sha256', getSigningSecret())
    .update(sessionId)
    .digest('hex')
  return `${sessionId}.${hmac}`
}

export function verifySignedSupportToken(rawToken: string | null | undefined): string | null {
  if (!rawToken) return null
  const parts = rawToken.trim().split('.')
  if (parts.length !== 2) return null

  const [sessionId, sig] = parts
  if (!/^[0-9a-f-]{36}$/i.test(sessionId) || !/^[0-9a-f]{64}$/i.test(sig)) {
    return null
  }

  const expected = signSessionId(sessionId).split('.')[1]
  const sigBuf = Buffer.from(sig, 'hex')
  const expBuf = Buffer.from(expected, 'hex')
  if (sigBuf.length !== expBuf.length) return null
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null

  return sessionId
}

function parseCookieValue(cookieHeader: string, name: string): string | null {
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const k = part.slice(0, idx).trim()
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim())
    }
  }
  return null
}

export function readVerifiedSupportSessionId(request?: Request): string | null {
  let req = request
  if (!req) {
    try {
      req = getRequest()
    } catch {
      return null
    }
  }
  if (!req) return null
  const cookieHeader = req.headers.get('cookie') ?? ''
  if (!cookieHeader) return null
  const rawValue = parseCookieValue(cookieHeader, SUPPORT_SESSION_COOKIE_NAME)
  return verifySignedSupportToken(rawValue)
}

export interface ActiveSupportSessionRecord {
  id: string
  platform_user_id: string
  target_tenant_id: string
  reason: string
  access_level: 'read_only' | 'support_write'
  expires_at: string
}

export async function findActiveSupportSession(params: {
  sessionId: string
  platformUserId: string
}): Promise<ActiveSupportSessionRecord | null> {
  const res = await queryBluewaveCore<ActiveSupportSessionRecord>(
    `SELECT id, platform_user_id, target_tenant_id, reason, access_level, expires_at
     FROM bluewave_core.tenant_support_sessions
     WHERE id = $1::uuid
       AND platform_user_id = $2::uuid
       AND revoked_at IS NULL
       AND expires_at > now()
     LIMIT 1`,
    [params.sessionId, params.platformUserId],
  )
  return res.rows[0] ?? null
}

export async function startSupportSession(params: {
  platformUserId: string
  authUserId: string
  targetTenantId: string
  reason: string
  accessLevel?: 'read_only' | 'support_write'
  ttlMinutes?: number
}): Promise<{ sessionId: string; expiresAt: string }> {
  const cleanReason = params.reason.trim()
  if (cleanReason.length < 5) {
    throw new Error('A support access reason of at least 5 characters is required.')
  }

  const accessLevel = params.accessLevel === 'support_write' ? 'support_write' : 'read_only'
  const ttl = Math.min(Math.max(params.ttlMinutes ?? DEFAULT_TTL_MINUTES, 5), 120)
  const expiresAt = new Date(Date.now() + ttl * 60_000).toISOString()

  const insertRes = await queryBluewaveCore<{ id: string; expires_at: string }>(
    `INSERT INTO bluewave_core.tenant_support_sessions (
       platform_user_id, target_tenant_id, reason, access_level, expires_at
     )
     VALUES ($1::uuid, $2::uuid, $3, $4, $5::timestamptz)
     RETURNING id, expires_at`,
    [params.platformUserId, params.targetTenantId, cleanReason, accessLevel, expiresAt],
  )

  const created = insertRes.rows[0]

  await queryBluewaveCore(
    `INSERT INTO bluewave_core.platform_audit_logs (
       actor_platform_user_id, action, module_code, entity_type, entity_id, metadata
     )
     VALUES ($1::uuid, 'support_session.started', 'support', 'tenant', $2, $3::jsonb)`,
    [
      params.platformUserId,
      params.targetTenantId,
      JSON.stringify({
        session_id: created.id,
        access_level: accessLevel,
        reason: cleanReason,
        expires_at: created.expires_at,
      }),
    ],
  )

  try {
    setCookie(SUPPORT_SESSION_COOKIE_NAME, signSessionId(created.id), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: ttl * 60,
    })
  } catch {
    // Outside server request context (e.g., tests)
  }

  invalidateTenantContextByUser(params.authUserId)
  return { sessionId: created.id, expiresAt: created.expires_at }
}

export async function endSupportSession(params: {
  sessionId?: string | null
  platformUserId: string
  authUserId: string
}): Promise<void> {
  if (params.sessionId) {
    const res = await queryBluewaveCore<{ target_tenant_id: string }>(
      `UPDATE bluewave_core.tenant_support_sessions
       SET revoked_at = now()
       WHERE id = $1::uuid
         AND platform_user_id = $2::uuid
         AND revoked_at IS NULL
       RETURNING target_tenant_id`,
      [params.sessionId, params.platformUserId],
    )

    if (res.rows[0]) {
      await queryBluewaveCore(
        `INSERT INTO bluewave_core.platform_audit_logs (
           actor_platform_user_id, action, module_code, entity_type, entity_id, metadata
         )
         VALUES ($1::uuid, 'support_session.ended', 'support', 'tenant', $2, $3::jsonb)`,
        [
          params.platformUserId,
          res.rows[0].target_tenant_id,
          JSON.stringify({ session_id: params.sessionId }),
        ],
      )
    }
  }

  try {
    deleteCookie(SUPPORT_SESSION_COOKIE_NAME, { path: '/' })
  } catch {
    // Outside server request context
  }

  invalidateTenantContextByUser(params.authUserId)
}
