/**
 * Unified Active POS Terminal & Drawer Session Synchronization Hook
 * Keeps Zustand terminal/session state fresh across focus, polling, and mutations,
 * and automatically clears stale carts when switching terminals or losing an OPEN session.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listPOSTerminalsServerFn } from '@/modules/pos/api/pos-checkout.api';
import { openPOSSessionServerFn } from '@/modules/pos/api/pos-sessions.api';
import type { PosTerminalDTO } from '@/modules/pos/services/pos-terminal.service';
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store';
import { resolveTerminalSessionSync } from '../utils/pos-session-sync';

export interface OpenTerminalSessionPayload {
  posTerminalId: string;
  openingFloat: string;
  notes?: string;
  confirmFloatOverride?: boolean;
}

export interface UsePosActiveTerminalSessionOptions {
  overrideTerminalId?: string;
}

export function usePosActiveTerminalSession(
  options?: UsePosActiveTerminalSessionOptions
) {
  const overrideTerminalId = options?.overrideTerminalId;
  const queryClient = useQueryClient();

  const selectedTerminalId = usePOSCartStore((s) => s.selectedTerminalId);
  const selectedSessionId = usePOSCartStore((s) => s.selectedSessionId);
  const selectedWarehouseId = usePOSCartStore((s) => s.selectedWarehouseId);
  const cartItemCount = usePOSCartStore((s) => s.items.length);
  const setTerminalSession = usePOSCartStore((s) => s.setTerminalSession);
  const clearCart = usePOSCartStore((s) => s.clearCart);

  const {
    data: terminals = [],
    isLoading,
    refetch: refetchTerminals,
  } = useQuery<PosTerminalDTO[]>({
    queryKey: ['pos-terminals'],
    queryFn: () => listPOSTerminalsServerFn({ data: { onlyActive: true } }),
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    staleTime: 10_000,
  });

  const activeTerminal = useMemo<PosTerminalDTO | null>(() => {
    if (overrideTerminalId) {
      return terminals.find((t) => t.id === overrideTerminalId) ?? null;
    }
    return terminals.find((t) => t.id === selectedTerminalId) ?? terminals[0] ?? null;
  }, [terminals, selectedTerminalId, overrideTerminalId]);

  const previousTerminalIdRef = useRef<string | null>(selectedTerminalId);

  useEffect(() => {
    if (isLoading) return;

    const decision = resolveTerminalSessionSync({
      previousTerminalId: previousTerminalIdRef.current,
      currentStore: {
        terminalId: selectedTerminalId,
        sessionId: selectedSessionId,
        warehouseId: selectedWarehouseId,
      },
      activeTerminal: activeTerminal
        ? {
            id: activeTerminal.id,
            activeSessionId: activeTerminal.activeSessionId,
            defaultWarehouseId: activeTerminal.defaultWarehouseId,
          }
        : null,
      cartItemCount,
    });

    if (decision.shouldSyncStore) {
      setTerminalSession(decision.next);
    }
    if (decision.shouldClearCart) {
      clearCart();
    }
    previousTerminalIdRef.current = decision.next.terminalId;
  }, [
    isLoading,
    activeTerminal,
    selectedTerminalId,
    selectedSessionId,
    selectedWarehouseId,
    cartItemCount,
    setTerminalSession,
    clearCart,
  ]);

  const selectTerminal = useCallback(
    (terminalId: string) => {
      const target = terminals.find((t) => t.id === terminalId);
      if (!target) return;

      const switchingTerminal =
        Boolean(selectedTerminalId) && selectedTerminalId !== target.id;
      const targetClosed = !target.activeSessionId;

      setTerminalSession({
        terminalId: target.id,
        sessionId: target.activeSessionId,
        warehouseId: target.defaultWarehouseId,
      });

      if (switchingTerminal || targetClosed) {
        clearCart();
      }
      previousTerminalIdRef.current = target.id;
    },
    [terminals, selectedTerminalId, setTerminalSession, clearCart]
  );

  const openSessionMutation = useMutation({
    mutationFn: (payload: OpenTerminalSessionPayload) =>
      openPOSSessionServerFn({ data: payload }),
    onSuccess: (openedSession, payload) => {
      const target = terminals.find((t) => t.id === payload.posTerminalId);
      setTerminalSession({
        terminalId: payload.posTerminalId,
        sessionId: openedSession.id,
        warehouseId: target?.defaultWarehouseId ?? selectedWarehouseId,
      });
      previousTerminalIdRef.current = payload.posTerminalId;
      void queryClient.invalidateQueries({ queryKey: ['pos-terminals'] });
      void queryClient.invalidateQueries({ queryKey: ['pos-sessions'] });
      void queryClient.invalidateQueries({ queryKey: ['pos-previous-closed-session'] });
    },
  });

  const activeTerminalId = activeTerminal?.id ?? null;
  const activeSessionId = activeTerminal?.activeSessionId ?? null;
  const activeWarehouseId = activeTerminal?.defaultWarehouseId ?? null;
  const hasOpenSession = Boolean(activeTerminal && activeTerminal.activeSessionId);
  const isSessionBlocked = !isLoading && !hasOpenSession;

  return {
    terminals,
    activeTerminal,
    activeTerminalId,
    activeSessionId,
    activeWarehouseId,
    isLoadingTerminals: isLoading,
    hasOpenSession,
    isSessionBlocked,
    refetchTerminals,
    selectTerminal,
    openSession: (payload: OpenTerminalSessionPayload) =>
      openSessionMutation.mutateAsync(payload),
    isOpeningSession: openSessionMutation.isPending,
    openSessionError:
      openSessionMutation.error instanceof Error
        ? openSessionMutation.error.message
        : null,
    resetOpenSessionError: openSessionMutation.reset,
  };
}
