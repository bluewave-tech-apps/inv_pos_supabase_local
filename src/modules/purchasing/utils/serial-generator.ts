/**
 * Client-safe Serial Number Prefix Generator & Validation Utilities
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/utils/serial-generator
 */

import Decimal from 'decimal.js';

export const MAX_SERIAL_NUMBER_LENGTH = 100;

export interface GenerateSerialsInput {
  prefix: string;
  startNumber: number;
  paddingWidth: number;
  targetQty: number;
  existingSerials: string[];
  blockedSerials?: Iterable<string>;
}

export interface GenerateSerialsResult {
  generated: string[];
  nextStartNumber: number;
  skippedCount: number;
}

/**
 * Parses a decimal quantity string and returns a positive whole integer if valid for serialization,
 * or null if zero, negative, fractional, or invalid.
 */
export function parseWholeSerialQuantity(value: string | number): number | null {
  try {
    const dec = new Decimal(value === '' ? '0' : value);
    if (!dec.isFinite() || dec.lte(0) || !dec.isInteger()) {
      return null;
    }
    const num = dec.toNumber();
    return Number.isSafeInteger(num) ? num : null;
  } catch {
    return null;
  }
}

/**
 * Normalizes a serial prefix and appends '-' when the prefix does not already end with a separator.
 */
export function normalizeSerialPrefix(prefix: string): string {
  const trimmed = prefix.trim().toUpperCase();
  if (!trimmed) return '';
  return /[-_/#]$/.test(trimmed) ? trimmed : `${trimmed}-`;
}

/**
 * Formats a single prefixed serial number with zero-padding.
 */
export function formatPrefixedSerial(
  prefix: string,
  seqNumber: number,
  paddingWidth: number
): string {
  const normalizedPrefix = normalizeSerialPrefix(prefix);
  const safeWidth = Math.max(1, Math.min(12, Math.floor(paddingWidth)));
  const safeSeq = Math.max(0, Math.floor(seqNumber));
  return `${normalizedPrefix}${String(safeSeq).padStart(safeWidth, '0')}`;
}

/**
 * Generates serial numbers for the remaining unassigned quantity (targetQty - existingSerials.length),
 * skipping any serials already present in existingSerials or blockedSerials.
 */
export function generateRemainingSerials(input: GenerateSerialsInput): GenerateSerialsResult {
  const normalizedPrefix = normalizeSerialPrefix(input.prefix);
  if (!normalizedPrefix) {
    throw new Error('Serial prefix is required.');
  }
  if (!Number.isInteger(input.targetQty) || input.targetQty <= 0) {
    throw new Error('Received quantity must be a whole number greater than 0.');
  }
  if (!Number.isInteger(input.startNumber) || input.startNumber < 0) {
    throw new Error('Start number must be a whole number (0 or greater).');
  }

  const remaining = Math.max(0, input.targetQty - input.existingSerials.length);
  if (remaining === 0) {
    return {
      generated: [],
      nextStartNumber: input.startNumber,
      skippedCount: 0,
    };
  }

  const used = new Set<string>();
  for (const s of input.existingSerials) {
    const norm = s.trim().toUpperCase();
    if (norm) used.add(norm);
  }
  if (input.blockedSerials) {
    for (const s of input.blockedSerials) {
      const norm = s.trim().toUpperCase();
      if (norm) used.add(norm);
    }
  }

  const generated: string[] = [];
  let seq = input.startNumber;
  let skippedCount = 0;
  const maxAttempts = remaining + used.size + 1000;
  let attempts = 0;

  while (generated.length < remaining && attempts < maxAttempts) {
    attempts += 1;
    const candidate = formatPrefixedSerial(normalizedPrefix, seq, input.paddingWidth);
    if (candidate.length > MAX_SERIAL_NUMBER_LENGTH) {
      throw new Error(
        `Generated serial "${candidate}" exceeds ${MAX_SERIAL_NUMBER_LENGTH} characters.`
      );
    }

    if (used.has(candidate)) {
      skippedCount += 1;
      seq += 1;
      continue;
    }

    used.add(candidate);
    generated.push(candidate);
    seq += 1;
  }

  if (generated.length < remaining) {
    throw new Error('Unable to generate enough unique serial numbers without collisions.');
  }

  return {
    generated,
    nextStartNumber: seq,
    skippedCount,
  };
}

/**
 * Returns the set of 0-based indices that share a duplicate non-empty serial (case-insensitive).
 */
export function findDuplicateSerialIndices(serials: string[]): Set<number> {
  const indexGroups = new Map<string, number[]>();
  serials.forEach((raw, idx) => {
    const norm = raw.trim().toUpperCase();
    if (!norm) return;
    const list = indexGroups.get(norm);
    if (list) {
      list.push(idx);
    } else {
      indexGroups.set(norm, [idx]);
    }
  });

  const duplicates = new Set<number>();
  for (const indices of indexGroups.values()) {
    if (indices.length > 1) {
      for (const idx of indices) {
        duplicates.add(idx);
      }
    }
  }
  return duplicates;
}
