import { describe, it, expect } from 'vitest';
import { Decimal } from 'decimal.js';
import { serializeForClient } from '@/lib/serialization/serialize-prisma';

function assertSerovalSafePlainTree(node: unknown, path = 'root'): void {
  if (
    node === null ||
    node === undefined ||
    typeof node === 'string' ||
    typeof node === 'number' ||
    typeof node === 'boolean'
  ) {
    return;
  }

  expect(typeof node, `${path} should not be bigint/function/symbol`).toBe('object');

  if (Array.isArray(node)) {
    node.forEach((item, index) => assertSerovalSafePlainTree(item, `${path}[${index}]`));
    return;
  }

  expect(
    Object.getPrototypeOf(node),
    `${path} must have plain Object.prototype for Seroval compatibility`
  ).toBe(Object.prototype);

  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    assertSerovalSafePlainTree(value, `${path}.${key}`);
  }
}

describe('serializeForClient', () => {
  it('converts Decimal, BigInt, and Date instances in a realistic listShipments payload into plain strings', () => {
    const createdAt = new Date('2026-12-02T22:00:00.000Z');
    const packedAt = new Date('2026-12-02T21:45:00.000Z');

    const rawPayload = {
      total: 1,
      items: [
        {
          id: 4n,
          companyId: 1n,
          branchId: 10n,
          fulfillmentId: 2n,
          shipmentNumber: 'SHP-2026-0004',
          shipmentType: 'COMPANY_DELIVERY',
          status: 'DRAFT',
          deliveryFee: new Decimal('25.5000'),
          goodsIssueTransactionId: null,
          createdAt,
          updatedAt: createdAt,
          addressSnapshot: {
            id: 9n,
            shipmentId: 4n,
            recipientName: 'Ali Hassan',
            recipientPhone: '+201000000001',
            city: 'Cairo',
            street: 'Tahrir St',
            latitude: new Decimal('30.04442000'),
            longitude: new Decimal('31.23571200'),
          },
          packages: [
            {
              id: 7n,
              packageNumber: 'PKG-001',
              grossWeightKg: new Decimal('4.250'),
              netWeightKg: new Decimal('3.900'),
              lengthCm: new Decimal('30.00'),
              widthCm: null,
              heightCm: undefined,
              packedAt,
            },
          ],
          fulfillment: {
            id: 2n,
            fulfillmentNumber: 'FUL-2026-0002',
            status: 'PACKED',
          },
        },
      ],
    };

    const serialized = serializeForClient(rawPayload);

    assertSerovalSafePlainTree(serialized);

    expect(serialized.total).toBe(1);
    expect(typeof serialized.total).toBe('number');
    expect(serialized.items[0].id).toBe('4');
    expect(serialized.items[0].companyId).toBe('1');
    expect(serialized.items[0].deliveryFee).toBe('25.5');
    expect(serialized.items[0].createdAt).toBe('2026-12-02T22:00:00.000Z');
    expect(serialized.items[0].addressSnapshot?.latitude).toBe('30.04442');
    expect(serialized.items[0].addressSnapshot?.longitude).toBe('31.235712');
    expect(serialized.items[0].packages[0].grossWeightKg).toBe('4.25');
    expect(serialized.items[0].packages[0].widthCm).toBeNull();
    expect(serialized.items[0].packages[0].heightCm).toBeUndefined();
    expect(serialized.items[0].packages[0].packedAt).toBe('2026-12-02T21:45:00.000Z');
    expect(() => JSON.stringify(serialized)).not.toThrow();
  });

  it('handles null, undefined, primitives, and empty arrays safely', () => {
    expect(serializeForClient(null)).toBeNull();
    expect(serializeForClient(undefined)).toBeUndefined();
    expect(serializeForClient(42)).toBe(42);
    expect(serializeForClient('ready')).toBe('ready');
    expect(serializeForClient(true)).toBe(true);
    expect(serializeForClient([])).toEqual([]);
  });
});
