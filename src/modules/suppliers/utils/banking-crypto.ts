/**
 * Banking Coordinates Encryption & Data Masking Utility
 * Feature: 009-supplier-management
 * Enforces AES-256-GCM encryption at rest and role-gated display masking.
 * @module modules/suppliers/utils/banking-crypto
 */

import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // Standard GCM IV length (96 bits)
const TAG_LENGTH = 16; // Standard GCM Auth Tag length (128 bits)

export const BANKING_ENCRYPTION_KEY_MISSING_CODE = 'BANKING_ENCRYPTION_KEY_MISSING';
export const BANKING_ENCRYPTION_USER_ERROR_MESSAGE =
  'Supplier banking encryption is not configured on the server. Please contact your system administrator.';

/**
 * Checks whether a banking encryption key is configured in the server environment.
 */
export function isBankingEncryptionKeyConfigured(): boolean {
  return Boolean(
    process.env.BANKING_ENCRYPTION_KEY?.trim() ||
    process.env.ENCRYPTION_KEY?.trim()
  );
}

/**
 * Type guard for missing banking encryption key errors.
 */
export function isBankingEncryptionKeyMissingError(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes(BANKING_ENCRYPTION_KEY_MISSING_CODE)
  );
}

/**
 * Logs internal configuration errors on the server and returns a safe error for UI responses.
 */
export function sanitizeBankingCryptoError(
  error: unknown,
  operation: 'encrypt' | 'decrypt'
): Error {
  if (isBankingEncryptionKeyMissingError(error)) {
    console.error(
      `[supplier-banking] Failed to ${operation} banking data: ${(error as Error).message}`
    );
    return new Error(BANKING_ENCRYPTION_USER_ERROR_MESSAGE);
  }

  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Derives a deterministic 32-byte AES key from environment configuration
 */
function getEncryptionKey(): Buffer {
  const secret =
    process.env.BANKING_ENCRYPTION_KEY?.trim() ||
    process.env.ENCRYPTION_KEY?.trim();

  if (!secret) {
    throw new Error(
      `${BANKING_ENCRYPTION_KEY_MISSING_CODE}: Set BANKING_ENCRYPTION_KEY or ENCRYPTION_KEY in environment configuration.`
    );
  }

  // Ensure exact 32 bytes using SHA-256
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypts sensitive plaintext (such as bank account numbers or IBANs) using AES-256-GCM
 * Serializes as base64 string: `${iv}:${tag}:${ciphertext}`
 */
export function encryptBankingData(plainText: string): string {
  if (!plainText) return '';

  const iv = crypto.randomBytes(IV_LENGTH);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encryptedBuffer = Buffer.concat([
    cipher.update(plainText, 'utf8'),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return `${iv.toString('base64')}:${tag.toString('base64')}:${encryptedBuffer.toString('base64')}`;
}

/**
 * Decrypts AES-256-GCM serialized banking data
 * Returns original plaintext or throws DecryptionError on tampering
 */
export function decryptBankingData(encryptedPayload: string): string {
  if (!encryptedPayload) return '';

  const parts = encryptedPayload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted banking payload format');
  }

  const [ivB64, tagB64, cipherB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(cipherB64, 'base64');

  if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
    throw new Error('Invalid initialization vector or authentication tag length');
  }

  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}

/**
 * Safe data masking for bank account numbers
 * Preserves the last 4 digits for visual verification (e.g. `****1234`)
 */
export function maskAccountNumber(accountNumber: string): string {
  if (!accountNumber) return '';
  const trimmed = accountNumber.trim();
  if (trimmed.length <= 4) {
    return '****';
  }
  const last4 = trimmed.slice(-4);
  return `****${last4}`;
}

/**
 * Safe data masking for IBANs
 * Preserves country code and last 4 alphanumeric characters (e.g. `EG** **** **** 9102`)
 */
export function maskIban(iban: string | null | undefined): string | null {
  if (!iban) return null;
  const clean = iban.replace(/\s+/g, '').toUpperCase();
  if (clean.length < 8) {
    return '****';
  }
  const country = clean.slice(0, 2);
  const last4 = clean.slice(-4);
  return `${country}** **** **** ${last4}`;
}

