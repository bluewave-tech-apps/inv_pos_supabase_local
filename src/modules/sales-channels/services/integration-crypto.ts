import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12
const AUTH_TAG_LENGTH = 16

/**
 * Resolves a 32-byte encryption key for a given version.
 * Checks INTEGRATION_ENCRYPTION_KEY_V<n>, then INTEGRATION_ENCRYPTION_KEY, then fallback deterministic key.
 */
export function resolveEncryptionKey(version = 1): Buffer {
  const envKey =
    process.env[`INTEGRATION_ENCRYPTION_KEY_V${version}`] ||
    process.env.INTEGRATION_ENCRYPTION_KEY ||
    process.env.NEXTAUTH_SECRET ||
    'dev-sales-channels-aes-256-gcm-master-key-32b!!'

  // Normalize to 32 bytes
  const buf = Buffer.from(envKey, 'utf8')
  if (buf.length === 32) {
    return buf
  }
  const padded = Buffer.alloc(32)
  buf.copy(padded, 0, 0, Math.min(buf.length, 32))
  return padded
}

/**
 * Encrypts an arbitrary object into AES-256-GCM string format:
 * `iv:authTag:ciphertext` (Base64)
 */
export function encryptPayload(data: Record<string, any>, keyVersion = 1): string {
  const key = resolveEncryptionKey(keyVersion)
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH })

  const plaintext = JSON.stringify(data)
  let encrypted = cipher.update(plaintext, 'utf8', 'base64')
  encrypted += cipher.final('base64')
  const authTag = cipher.getAuthTag()

  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted}`
}

/**
 * Decrypts an AES-256-GCM string format: `iv:authTag:ciphertext`
 */
export function decryptPayload(encryptedStr: string, keyVersion = 1): Record<string, any> {
  const parts = encryptedStr.split(':')
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format. Expected iv:authTag:ciphertext')
  }

  const [ivB64, authTagB64, cipherB64] = parts
  const key = resolveEncryptionKey(keyVersion)
  const iv = Buffer.from(ivB64, 'base64')
  const authTag = Buffer.from(authTagB64, 'base64')

  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH })
  decipher.setAuthTag(authTag)

  let decrypted = decipher.update(cipherB64, 'base64', 'utf8')
  decrypted += decipher.final('utf8')

  return JSON.parse(decrypted)
}

/**
 * Computes masked key hint: '••••' + last 4 characters only when length >= 8, otherwise null
 */
export function maskKeyHint(val?: string | null): string | null {
  if (!val || typeof val !== 'string') {
    return null
  }
  const trimmed = val.trim()
  if (trimmed.length < 8) {
    return null
  }
  return `••••${trimmed.slice(-4)}`
}

const SENSITIVE_KEYS = new Set([
  'secret',
  'clientsecret',
  'client_secret',
  'apikey',
  'api_key',
  'password',
  'token',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'privatekey',
  'private_key',
  'webhooksecret',
  'webhook_secret',
  'credentials',
  'authorization',
])

/**
 * Recursively redacts sensitive credential fields in logs, audit records, and error details
 */
export function redactSensitiveFields(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj
  }
  if (typeof obj !== 'object') {
    return obj
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => redactSensitiveFields(item))
  }

  const result: Record<string, any> = {}
  for (const [key, val] of Object.entries(obj)) {
    const lowerKey = key.toLowerCase().replace(/[-_]/g, '')
    if (typeof val === 'object' && val !== null) {
      result[key] = redactSensitiveFields(val)
    } else if (SENSITIVE_KEYS.has(lowerKey)) {
      result[key] = '[REDACTED]'
    } else {
      result[key] = val
    }
  }
  return result
}
