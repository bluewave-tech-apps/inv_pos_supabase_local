/**
 * AES-256-GCM authenticated encryption, key-version rotation, safe key-hint masking,
 * HMAC-SHA256 webhook verification, and recursive sensitive-field redaction.
 * Uses only Node.js built-in `node:crypto` and fails closed when encryption keys
 * are missing or malformed.
 */

import crypto from 'node:crypto'

export interface IntegrationCredentialsPayload {
  apiKey?: string
  apiSecret?: string
  accessToken?: string
  refreshToken?: string
  webhookSecret?: string
  extra?: Record<string, string>
}

export type ClearableCredentialField =
  | 'apiKey'
  | 'apiSecret'
  | 'accessToken'
  | 'refreshToken'
  | 'webhookSecret'
  | 'extra'

export class IntegrationEncryptionConfigError extends Error {
  readonly code = 'INTEGRATION_ENCRYPTION_CONFIG_ERROR'
  constructor(message: string) {
    super(message)
    this.name = 'IntegrationEncryptionConfigError'
  }
}

export class IntegrationSecretDecryptionError extends Error {
  readonly code = 'INTEGRATION_SECRET_DECRYPTION_ERROR'
  constructor(message: string) {
    super(message)
    this.name = 'IntegrationSecretDecryptionError'
  }
}

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH_BYTES = 12
const AUTH_TAG_LENGTH_BYTES = 16
const KEY_LENGTH_BYTES = 32
const ENVELOPE_PREFIX = /^v(\d+):([^:]+):([^:]+):([^:]+)$/

const SENSITIVE_KEY_EXACT = new Set([
  'apikey',
  'api_key',
  'apisecret',
  'api_secret',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'webhooksecret',
  'webhook_secret',
  'secret',
  'secrets',
  'token',
  'password',
  'passwd',
  'authorization',
  'privatekey',
  'private_key',
  'clientsecret',
  'client_secret',
  'credential',
  'credentials',
  'encryptedpayload',
  'encrypted_payload',
  'x-webhook-signature',
  'x_webhook_signature',
])

const PRESERVED_SAFE_KEYS = new Set([
  'hascredentials',
  'keyhint',
  'encryptionkeyversion',
])

function decodeKeyMaterial(raw: string, envVarName: string): Buffer {
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new IntegrationEncryptionConfigError(`${envVarName} must not be empty`)
  }

  let buf: Buffer
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    buf = Buffer.from(trimmed, 'hex')
  } else {
    buf = Buffer.from(trimmed, 'base64')
  }

  if (buf.length !== KEY_LENGTH_BYTES) {
    throw new IntegrationEncryptionConfigError(
      `${envVarName} must decode to exactly 32 bytes (256-bit AES key); received ${buf.length} bytes`
    )
  }

  return buf
}

export function getActiveEncryptionKeyVersion(): number {
  const rawVer = process.env.INTEGRATION_ENCRYPTION_KEY_VERSION
  if (!rawVer) return 1
  const parsed = Number.parseInt(rawVer, 10)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new IntegrationEncryptionConfigError(
      'INTEGRATION_ENCRYPTION_KEY_VERSION must be a positive integer'
    )
  }
  return parsed
}

function resolveKeyForVersion(version: number): Buffer {
  const versionedEnvName = `INTEGRATION_ENCRYPTION_KEY_V${version}`
  const versionedRaw = process.env[versionedEnvName]
  if (versionedRaw && versionedRaw.trim().length > 0) {
    return decodeKeyMaterial(versionedRaw, versionedEnvName)
  }

  const activeVersion = getActiveEncryptionKeyVersion()
  if (version === activeVersion || version === 1) {
    const primaryRaw = process.env.INTEGRATION_ENCRYPTION_KEY
    if (!primaryRaw) {
      throw new IntegrationEncryptionConfigError(
        `Missing INTEGRATION_ENCRYPTION_KEY (required fail-closed for key version ${version})`
      )
    }
    return decodeKeyMaterial(primaryRaw, 'INTEGRATION_ENCRYPTION_KEY')
  }

  throw new IntegrationEncryptionConfigError(
    `Missing encryption key for version ${version} (${versionedEnvName})`
  )
}

/**
 * Computes masked suffix `••••` + last 4 characters ONLY when raw secret length >= 8.
 * Returns null otherwise to avoid short-token disclosure.
 */
export function computeKeyHint(
  credentials: IntegrationCredentialsPayload | null | undefined
): string | null {
  if (!credentials) return null
  const candidate =
    credentials.apiKey ??
    credentials.accessToken ??
    credentials.apiSecret ??
    credentials.webhookSecret ??
    credentials.refreshToken ??
    (credentials.extra ? Object.values(credentials.extra)[0] : undefined)

  if (typeof candidate !== 'string') return null
  const trimmed = candidate.trim()
  if (trimmed.length < 8) {
    return null
  }
  return `••••${trimmed.slice(-4)}`
}

export function encryptCredentials(
  payload: IntegrationCredentialsPayload,
  keyVersion: number = getActiveEncryptionKeyVersion()
): { encryptedPayload: string; encryptionKeyVersion: number; keyHint: string | null } {
  const key = resolveKeyForVersion(keyVersion)
  const iv = crypto.randomBytes(IV_LENGTH_BYTES)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  })
  const serialized = JSON.stringify(payload)
  const ciphertext = Buffer.concat([cipher.update(serialized, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()

  const envelope = [
    `v${keyVersion}`,
    iv.toString('base64'),
    authTag.toString('base64'),
    ciphertext.toString('base64'),
  ].join(':')

  return {
    encryptedPayload: envelope,
    encryptionKeyVersion: keyVersion,
    keyHint: computeKeyHint(payload),
  }
}

export function decryptCredentials(envelope: string): {
  payload: IntegrationCredentialsPayload
  keyVersion: number
} {
  const match = ENVELOPE_PREFIX.exec(envelope.trim())
  if (!match) {
    throw new IntegrationSecretDecryptionError('Malformed integration secret envelope')
  }

  const keyVersion = Number.parseInt(match[1], 10)
  if (!Number.isInteger(keyVersion) || keyVersion <= 0) {
    throw new IntegrationSecretDecryptionError('Invalid encryption key version in envelope')
  }

  const key = resolveKeyForVersion(keyVersion)
  const iv = Buffer.from(match[2], 'base64')
  const authTag = Buffer.from(match[3], 'base64')
  const ciphertext = Buffer.from(match[4], 'base64')

  if (iv.length !== IV_LENGTH_BYTES || authTag.length !== AUTH_TAG_LENGTH_BYTES) {
    throw new IntegrationSecretDecryptionError('Invalid IV or AEAD auth tag length')
  }

  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    })
    decipher.setAuthTag(authTag)
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
      'utf8'
    )
    const parsed = JSON.parse(decrypted) as IntegrationCredentialsPayload
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new IntegrationSecretDecryptionError('Decrypted secret payload is not an object')
    }
    return { payload: parsed, keyVersion }
  } catch (err) {
    if (err instanceof IntegrationSecretDecryptionError || err instanceof IntegrationEncryptionConfigError) {
      throw err
    }
    throw new IntegrationSecretDecryptionError(
      'Failed to authenticate or decrypt integration secret envelope'
    )
  }
}

/**
 * Merges incoming partial credential updates with existing stored encrypted credentials,
 * honoring explicit `clearCredentialFields` removals without overwriting omitted fields.
 */
export function mergeAndEncryptCredentials(
  existingEncryptedEnvelope: string | null | undefined,
  incoming?: IntegrationCredentialsPayload,
  clearFields?: ClearableCredentialField[],
  targetKeyVersion: number = getActiveEncryptionKeyVersion()
): {
  encryptedPayload: string | null
  encryptionKeyVersion: number
  keyHint: string | null
  hasCredentials: boolean
} {
  const base: IntegrationCredentialsPayload = existingEncryptedEnvelope
    ? decryptCredentials(existingEncryptedEnvelope).payload
    : {}

  const merged: IntegrationCredentialsPayload = { ...base }
  if (base.extra) {
    merged.extra = { ...base.extra }
  }

  if (clearFields) {
    for (const field of clearFields) {
      delete merged[field]
    }
  }

  if (incoming) {
    if (incoming.apiKey !== undefined) merged.apiKey = incoming.apiKey
    if (incoming.apiSecret !== undefined) merged.apiSecret = incoming.apiSecret
    if (incoming.accessToken !== undefined) merged.accessToken = incoming.accessToken
    if (incoming.refreshToken !== undefined) merged.refreshToken = incoming.refreshToken
    if (incoming.webhookSecret !== undefined) merged.webhookSecret = incoming.webhookSecret
    if (incoming.extra !== undefined) {
      merged.extra = { ...(merged.extra ?? {}), ...incoming.extra }
    }
  }

  const hasAny =
    Boolean(merged.apiKey) ||
    Boolean(merged.apiSecret) ||
    Boolean(merged.accessToken) ||
    Boolean(merged.refreshToken) ||
    Boolean(merged.webhookSecret) ||
    Boolean(merged.extra && Object.keys(merged.extra).length > 0)

  if (!hasAny) {
    return {
      encryptedPayload: null,
      encryptionKeyVersion: targetKeyVersion,
      keyHint: null,
      hasCredentials: false,
    }
  }

  const encrypted = encryptCredentials(merged, targetKeyVersion)
  return {
    encryptedPayload: encrypted.encryptedPayload,
    encryptionKeyVersion: encrypted.encryptionKeyVersion,
    keyHint: encrypted.keyHint,
    hasCredentials: true,
  }
}

/**
 * Re-encrypts an existing envelope under a new key version with a fresh CSPRNG IV.
 */
export function reencryptSecretsEnvelope(
  existingEncryptedEnvelope: string,
  targetKeyVersion: number = getActiveEncryptionKeyVersion()
): { encryptedPayload: string; encryptionKeyVersion: number; keyHint: string | null } {
  const { payload } = decryptCredentials(existingEncryptedEnvelope)
  return encryptCredentials(payload, targetKeyVersion)
}

/**
 * Produces HMAC-SHA256 hex digest over timestamp.rawBody for outbound/test signatures.
 */
export function signWebhookPayload(
  secret: string,
  timestampSeconds: string | number,
  rawBody: string
): string {
  const signedContent = `${timestampSeconds}.${rawBody}`
  return crypto.createHmac('sha256', secret).update(signedContent, 'utf8').digest('hex')
}

/**
 * Constant-time verification of HMAC-SHA256 webhook signature (`sha256=<hex>` or raw hex).
 */
export function verifyWebhookSignature(
  secret: string,
  timestampHeader: string,
  rawBody: string,
  signatureHeader: string
): boolean {
  if (!secret || !signatureHeader || !timestampHeader) return false
  const cleanedSig = signatureHeader.trim().replace(/^sha256=/i, '').toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(cleanedSig)) return false

  const expectedHex = signWebhookPayload(secret, timestampHeader.trim(), rawBody)
  const expectedBuf = Buffer.from(expectedHex, 'hex')
  const actualBuf = Buffer.from(cleanedSig, 'hex')

  if (expectedBuf.length !== actualBuf.length) return false
  return crypto.timingSafeEqual(expectedBuf, actualBuf)
}

/**
 * Validates replay protection timestamp window (default +/- 300 seconds / 5 minutes).
 */
export function isWebhookTimestampWithinWindow(
  timestampHeader: string,
  nowMs: number = Date.now(),
  maxSkewSeconds: number = 300
): boolean {
  const trimmed = timestampHeader.trim()
  if (!trimmed) return false

  let eventMs: number
  if (/^\d+$/.test(trimmed)) {
    const num = Number.parseInt(trimmed, 10)
    eventMs = trimmed.length >= 13 ? num : num * 1000
  } else {
    eventMs = Date.parse(trimmed)
  }

  if (!Number.isFinite(eventMs)) return false
  return Math.abs(nowMs - eventMs) <= maxSkewSeconds * 1000
}

function isSensitiveKeyName(key: string): boolean {
  const normalized = key.trim().toLowerCase()
  if (PRESERVED_SAFE_KEYS.has(normalized)) return false
  if (SENSITIVE_KEY_EXACT.has(normalized)) return true
  return (
    normalized.includes('secret') ||
    normalized.includes('token') ||
    normalized.includes('password') ||
    normalized.includes('apikey') ||
    normalized.includes('api_key') ||
    normalized.includes('signature')
  )
}

/**
 * Recursively strips/masks sensitive credentials, tokens, secrets, and raw keys
 * before persisting audit snapshots, outbox events, or sync logs.
 */
export function redactSensitiveFields<T>(value: T): T {
  const seen = new WeakSet<object>()

  const walk = (node: unknown, keyHint?: string): unknown => {
    if (keyHint && isSensitiveKeyName(keyHint)) {
      if (node === null || node === undefined) return node
      return '[REDACTED]'
    }

    if (node === null || node === undefined) return node
    if (typeof node === 'bigint') return node.toString()
    if (node instanceof Date) return node.toISOString()

    if (typeof node === 'string') {
      if (/^bearer\s+[a-z0-9._-]+$/i.test(node.trim())) {
        return 'Bearer [REDACTED]'
      }
      return node
    }

    if (typeof node !== 'object') return node

    if (seen.has(node as object)) {
      return '[Circular]'
    }
    seen.add(node as object)

    if (Array.isArray(node)) {
      return node.map((item) => walk(item))
    }

    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      out[k] = walk(v, k)
    }
    return out
  }

  return walk(value) as T
}

