/**
 * Server-Side Client Identity & IP Resolution for Rate Limiting
 *
 * Extracts client IP safely (respecting TRUST_PROXY & prod-server's internal peer IP
 * header) and derives a non-DB JWT `sub` identifier from Bearer tokens or Supabase
 * SSR cookies so shared-NAT POS terminals do not collide.
 *
 * @module lib/rate-limit/identity.server
 */

import { createHash } from 'node:crypto'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export interface ActorIdentity {
  ip: string
  userSubHash: string | null
  primaryKey: string
  isUserKeyed: boolean
}

export function hashIdentifier(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 16)
}

export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null
  let value = raw.trim()
  if (!value) return null

  if (value.startsWith('::ffff:')) {
    value = value.slice(7)
  }

  // Strip port on IPv4:port
  const ipv4PortMatch = value.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/)
  if (ipv4PortMatch?.[1]) {
    value = ipv4PortMatch[1]
  }

  // Strip brackets on [IPv6]:port
  const ipv6BracketMatch = value.match(/^\[([^\]]+)\](?::\d+)?$/)
  if (ipv6BracketMatch?.[1]) {
    value = ipv6BracketMatch[1]
  }

  if (!value || value.length > 64 || /\s/.test(value)) {
    return null
  }
  return value
}

export function extractClientIp(
  request: Request,
  trustProxy: boolean,
  options?: {
    trustCloudflare?: boolean
    trustedProxyHops?: number
  },
): string {
  if (trustProxy) {
    const trustCloudflare =
      options?.trustCloudflare ??
      (() => {
        const flag = process.env.TRUST_CLOUDFLARE?.trim().toLowerCase()
        return flag === 'true' || flag === '1'
      })()

    if (trustCloudflare) {
      const cfIp = normalizeIp(request.headers.get('cf-connecting-ip'))
      if (cfIp) return cfIp
    }

    const rawHops =
      options?.trustedProxyHops ??
      Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? '', 10)
    const trustedProxyHops =
      Number.isFinite(rawHops) && rawHops >= 1 && rawHops <= 10 ? rawHops : 1

    const forwardedFor = request.headers.get('x-forwarded-for')
    if (forwardedFor) {
      const ips = forwardedFor
        .split(',')
        .map((segment) => normalizeIp(segment))
        .filter((ip): ip is string => Boolean(ip))
      if (ips.length > 0) {
        const clientIndex = Math.max(0, ips.length - trustedProxyHops)
        return ips[clientIndex]
      }
    }

    const realIp = normalizeIp(request.headers.get('x-real-ip'))
    if (realIp) return realIp
  }

  const internalIp = normalizeIp(request.headers.get('x-internal-remote-ip'))
  if (internalIp) return internalIp

  return '127.0.0.1'
}

function decodeJwtPayloadSub(token: string): string | null {
  const parts = token.split('.')
  if (parts.length !== 3 || !parts[1]) return null

  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    const json = Buffer.from(padded, 'base64').toString('utf8')
    const parsed = JSON.parse(json) as { sub?: unknown }
    if (typeof parsed.sub === 'string' && UUID_REGEX.test(parsed.sub)) {
      return parsed.sub
    }
  } catch {
    return null
  }
  return null
}

function parseCookiePairs(cookieHeader: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const rawPart of cookieHeader.split(';')) {
    const idx = rawPart.indexOf('=')
    if (idx <= 0) continue
    const name = rawPart.slice(0, idx).trim()
    const value = rawPart.slice(idx + 1).trim()
    if (name) {
      map.set(name, value)
    }
  }
  return map
}

function decodeSupabaseCookieValue(rawCookie: string): string | null {
  let value = rawCookie
  try {
    value = decodeURIComponent(rawCookie)
  } catch {
    // Use raw value if URI-decoding fails
  }

  if (value.startsWith('base64-')) {
    const b64 = value.slice('base64-'.length)
    try {
      value = Buffer.from(b64, 'base64').toString('utf8')
    } catch {
      try {
        value = Buffer.from(b64, 'base64url').toString('utf8')
      } catch {
        return null
      }
    }
  }

  try {
    const parsed = JSON.parse(value) as { access_token?: unknown } | [unknown]
    if (Array.isArray(parsed) && typeof parsed[0] === 'string') {
      return parsed[0]
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      typeof parsed.access_token === 'string'
    ) {
      return parsed.access_token
    }
  } catch {
    // Ignore malformed cookie payloads
  }

  return null
}

/**
 * Extract the authenticated JWT subject UUID from Authorization Bearer header
 * or Supabase SSR cookies (including chunked `.0`/`.1` cookies) without DB calls.
 */
export function extractJwtSubjectFromRequest(request: Request): string | null {
  const authHeader =
    request.headers.get('authorization') ?? request.headers.get('Authorization')
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i)
    if (match?.[1]) {
      const sub = decodeJwtPayloadSub(match[1].trim())
      if (sub) return sub
    }
  }

  const cookieHeader = request.headers.get('cookie')
  if (!cookieHeader) return null

  const cookies = parseCookiePairs(cookieHeader)
  const chunkedGroups = new Map<string, Array<{ index: number; value: string }>>()

  for (const [name, value] of cookies.entries()) {
    if (!name.startsWith('sb-')) continue

    if (name.endsWith('-auth-token')) {
      const accessToken = decodeSupabaseCookieValue(value)
      if (accessToken) {
        const sub = decodeJwtPayloadSub(accessToken)
        if (sub) return sub
      }
      continue
    }

    const chunkMatch = name.match(/^(sb-.+-auth-token)\.(\d+)$/)
    if (chunkMatch?.[1] && chunkMatch[2]) {
      const baseName = chunkMatch[1]
      const index = Number(chunkMatch[2])
      const group = chunkedGroups.get(baseName) ?? []
      group.push({ index, value })
      chunkedGroups.set(baseName, group)
    }
  }

  for (const chunks of chunkedGroups.values()) {
    chunks.sort((a, b) => a.index - b.index)
    const joined = chunks.map((c) => c.value).join('')
    const accessToken = decodeSupabaseCookieValue(joined)
    if (accessToken) {
      const sub = decodeJwtPayloadSub(accessToken)
      if (sub) return sub
    }
  }

  return null
}

export function extractActorIdentifier(
  request: Request,
  trustProxy: boolean,
): ActorIdentity {
  const ip = extractClientIp(request, trustProxy)
  const userSub = extractJwtSubjectFromRequest(request)

  if (userSub) {
    const userSubHash = hashIdentifier(userSub)
    return {
      ip,
      userSubHash,
      primaryKey: `user:${userSubHash}`,
      isUserKeyed: true,
    }
  }

  return {
    ip,
    userSubHash: null,
    primaryKey: `ip:${ip}`,
    isUserKeyed: false,
  }
}
