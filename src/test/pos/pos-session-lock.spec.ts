/**
 * Vitest: POS Terminal Session Lock & Synchronization Tests
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { posAuditService } from '@/modules/pos/services/pos-audit.service';
import { posSalesService } from '@/modules/pos/services/pos-sales.service';
import { resolveTerminalSessionSync } from '@/modules/pos/utils/pos-session-sync';

describe('resolveTerminalSessionSync', () => {
  it('syncs null session and clears stale cart on initial load when terminal has no OPEN session', () => {
    const decision = resolveTerminalSessionSync({
      previousTerminalId: null,
      currentStore: {
        terminalId: null,
        sessionId: null,
        warehouseId: null,
      },
      activeTerminal: {
        id: 'term-1',
        activeSessionId: null,
        defaultWarehouseId: 'wh-1',
      },
      cartItemCount: 2,
    });

    expect(decision.shouldSyncStore).toBe(true);
    expect(decision.shouldClearCart).toBe(true);
    expect(decision.next).toEqual({
      terminalId: 'term-1',
      sessionId: null,
      warehouseId: 'wh-1',
    });
  });

  it('clears cart when switching from one terminal to another', () => {
    const openToOpen = resolveTerminalSessionSync({
      previousTerminalId: 'term-1',
      currentStore: {
        terminalId: 'term-1',
        sessionId: '10',
        warehouseId: 'wh-1',
      },
      activeTerminal: {
        id: 'term-2',
        activeSessionId: '20',
        defaultWarehouseId: 'wh-2',
      },
      cartItemCount: 1,
    });

    expect(openToOpen.shouldSyncStore).toBe(true);
    expect(openToOpen.shouldClearCart).toBe(true);
    expect(openToOpen.next).toEqual({
      terminalId: 'term-2',
      sessionId: '20',
      warehouseId: 'wh-2',
    });

    const openToClosed = resolveTerminalSessionSync({
      previousTerminalId: 'term-1',
      currentStore: {
        terminalId: 'term-1',
        sessionId: '10',
        warehouseId: 'wh-1',
      },
      activeTerminal: {
        id: 'term-3',
        activeSessionId: null,
        defaultWarehouseId: 'wh-3',
      },
      cartItemCount: 0,
    });

    expect(openToClosed.shouldSyncStore).toBe(true);
    expect(openToClosed.shouldClearCart).toBe(true);
  });

  it('clears cart and syncs null session when an open session is closed externally', () => {
    const decision = resolveTerminalSessionSync({
      previousTerminalId: 'term-1',
      currentStore: {
        terminalId: 'term-1',
        sessionId: '42',
        warehouseId: 'wh-1',
      },
      activeTerminal: {
        id: 'term-1',
        activeSessionId: null,
        defaultWarehouseId: 'wh-1',
      },
      cartItemCount: 3,
    });

    expect(decision.shouldSyncStore).toBe(true);
    expect(decision.shouldClearCart).toBe(true);
    expect(decision.next.sessionId).toBeNull();
  });

  it('syncs new session id without clearing cart when a session is opened on the same terminal', () => {
    const decision = resolveTerminalSessionSync({
      previousTerminalId: 'term-1',
      currentStore: {
        terminalId: 'term-1',
        sessionId: null,
        warehouseId: 'wh-1',
      },
      activeTerminal: {
        id: 'term-1',
        activeSessionId: '43',
        defaultWarehouseId: 'wh-1',
      },
      cartItemCount: 0,
    });

    expect(decision.shouldSyncStore).toBe(true);
    expect(decision.shouldClearCart).toBe(false);
    expect(decision.next.sessionId).toBe('43');
  });

  it('returns no-op when terminal, session, and warehouse are already in sync', () => {
    const decision = resolveTerminalSessionSync({
      previousTerminalId: 'term-1',
      currentStore: {
        terminalId: 'term-1',
        sessionId: '43',
        warehouseId: 'wh-1',
      },
      activeTerminal: {
        id: 'term-1',
        activeSessionId: '43',
        defaultWarehouseId: 'wh-1',
      },
      cartItemCount: 2,
    });

    expect(decision.shouldSyncStore).toBe(false);
    expect(decision.shouldClearCart).toBe(false);
  });
});

describe('posSalesService.suspendCart session enforcement', () => {
  const baseInput = {
    posTerminalId: 'term-1',
    couponCodes: [],
    promotionCodes: [],
    lines: [
      {
        inventoryItemId: '100',
        warehouseId: '1',
        unitOfMeasureId: '1',
        quantity: '1',
        manualDiscountAmount: '0',
      },
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(prisma.posTerminal, 'findFirst').mockResolvedValue({
      id: 'term-1',
      companyId: 1n,
      branchId: 1n,
      storeId: 'store-1',
      terminalCode: 'POS_SUEZ_TERM_1',
      isActive: true,
    } as any);
  });

  it('rejects holding a cart when no OPEN session exists on the terminal', async () => {
    vi.spyOn(prisma.posSession, 'findFirst').mockResolvedValue(null);

    await expect(
      posSalesService.suspendCart(baseInput, '5', '1')
    ).rejects.toThrow(/no active OPEN session/i);
  });

  it('rejects holding a cart when supplied posSessionId is CLOSED', async () => {
    vi.spyOn(prisma.posSession, 'findFirst').mockResolvedValue({
      id: 99n,
      status: 'CLOSED',
    } as any);

    await expect(
      posSalesService.suspendCart(
        { ...baseInput, posSessionId: '99' },
        '5',
        '1'
      )
    ).rejects.toThrow(/no active OPEN session/i);
  });

  it('creates suspended cart linked to the active OPEN session', async () => {
    vi.spyOn(prisma.posSession, 'findFirst').mockResolvedValue({
      id: 77n,
      status: 'OPEN',
    } as any);
    vi.spyOn(posAuditService, 'recordInTx').mockResolvedValue(undefined as any);

    const createSpy = vi.fn().mockResolvedValue({
      id: 'cart-1',
      companyId: 1n,
      branchId: 1n,
      storeId: 'store-1',
      posTerminalId: 'term-1',
      posSessionId: 77n,
      customerId: null,
      customer: null,
      createdByEmployeeId: 5n,
      createdByEmployee: { firstName: 'Sara', lastName: 'Ali' },
      cartReference: 'HOLD-POS_SUEZ_TERM_1-TEST',
      status: 'SUSPENDED',
      couponCodes: [],
      notes: null,
      expiresAt: null,
      createdAt: new Date('2026-11-29T03:00:00Z'),
      updatedAt: new Date('2026-11-29T03:00:00Z'),
      lines: [
        {
          id: 'line-1',
          inventoryItemId: 100n,
          warehouseId: 1n,
          unitOfMeasureId: 1n,
          quantity: { toString: () => '1.0000' },
          manualUnitPrice: null,
          manualDiscountAmount: { toString: () => '0.0000' },
          notes: null,
          inventoryItem: {
            productVariant: {
              sku: 'SKU-1',
              product: { name: 'Coffee' },
            },
          },
        },
      ],
    });

    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) =>
      cb({
        posSuspendedCart: { create: createSpy },
      })
    );

    const res = await posSalesService.suspendCart(baseInput, '5', '1');

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          posSessionId: 77n,
        }),
      })
    );
    expect(res.posSessionId).toBe('77');
    expect(res.status).toBe('SUSPENDED');
  });
});
