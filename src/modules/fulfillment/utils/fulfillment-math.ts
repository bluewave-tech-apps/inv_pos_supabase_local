/**
 * Fulfillment Math & Unit Conversion Helpers
 * Uses Decimal.js for precise inventory arithmetic
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/utils/fulfillment-math
 */

import Decimal from 'decimal.js';

// Configure Decimal.js precision for financial & inventory quantities
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

/**
 * Converts order unit quantity to base inventory unit quantity
 * baseQty = orderQty * conversionFactor
 */
export function toBaseQuantity(
  orderQuantity: number | string | Decimal,
  conversionFactor: number | string | Decimal
): Decimal {
  const oq = new Decimal(orderQuantity || 0);
  const cf = new Decimal(conversionFactor || 1);
  return oq.mul(cf);
}

/**
 * Converts base inventory unit quantity to order unit quantity
 * orderQty = baseQty / conversionFactor
 */
export function toOrderQuantity(
  baseQuantity: number | string | Decimal,
  conversionFactor: number | string | Decimal
): Decimal {
  const bq = new Decimal(baseQuantity || 0);
  const cf = new Decimal(conversionFactor || 1);
  if (cf.isZero()) {
    throw new Error('Conversion factor cannot be zero');
  }
  return bq.div(cf);
}

/**
 * Calculates remaining quantity to fulfill
 * remaining = max(0, requested - fulfilled)
 */
export function calculateRemainingQuantity(
  requestedQuantity: number | string | Decimal,
  fulfilledQuantity: number | string | Decimal
): Decimal {
  const req = new Decimal(requestedQuantity || 0);
  const ful = new Decimal(fulfilledQuantity || 0);
  const rem = req.sub(ful);
  return rem.isNegative() ? new Decimal(0) : rem;
}

/**
 * Calculates package volume in cubic meters (m³)
 * Inputs in centimeters (cm): (L * W * H) / 1,000,000
 */
export function calculatePackageVolumeM3(
  lengthCm?: number | string | Decimal | null,
  widthCm?: number | string | Decimal | null,
  heightCm?: number | string | Decimal | null
): Decimal | null {
  if (lengthCm == null || widthCm == null || heightCm == null) {
    return null;
  }
  const l = new Decimal(lengthCm);
  const w = new Decimal(widthCm);
  const h = new Decimal(heightCm);
  if (l.isNegative() || w.isNegative() || h.isNegative()) {
    return null;
  }
  // cm³ to m³ = divide by 1,000,000
  return l.mul(w).mul(h).div(1_000_000);
}

/**
 * Generates a customer pickup verification code using CSPRNG
 * e.g., 6 alphanumeric uppercase characters, excluding easily confused characters (O, 0, I, 1)
 */
export function generateVerificationCode(length: number = 6): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint32Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += charset[bytes[i] % charset.length];
  }
  return code;
}

/**
 * Checks if order is fully fulfilled
 */
export function isFullyFulfilled(
  requestedQuantity: number | string | Decimal,
  fulfilledQuantity: number | string | Decimal
): boolean {
  const req = new Decimal(requestedQuantity || 0);
  const ful = new Decimal(fulfilledQuantity || 0);
  return ful.gte(req);
}

/**
 * Resolves the packable quantity for a fulfillment line:
 * uses acceptedQuantity when quality inspection has accepted units,
 * otherwise falls back to pickedQuantity.
 */
export function getPackableQuantity(line: {
  acceptedQuantity?: number | string | Decimal | null;
  pickedQuantity?: number | string | Decimal | null;
}): Decimal {
  const accepted = new Decimal(line.acceptedQuantity?.toString() || 0);
  if (accepted.gt(0)) {
    return accepted;
  }
  return new Decimal(line.pickedQuantity?.toString() || 0);
}

/**
 * Calculates remaining packable quantity for a fulfillment line:
 * max(0, packable - packed)
 */
export function getRemainingPackableQuantity(line: {
  acceptedQuantity?: number | string | Decimal | null;
  pickedQuantity?: number | string | Decimal | null;
  packedQuantity?: number | string | Decimal | null;
}): Decimal {
  const packable = getPackableQuantity(line);
  const packed = new Decimal(line.packedQuantity?.toString() || 0);
  return Decimal.max(0, packable.sub(packed));
}
