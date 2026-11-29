/**
 * Pure Terminal Session Synchronization Decision Logic
 * Feature: POS Terminal Session Lock & Enforcement
 */

export interface SessionSyncSnapshot {
  terminalId: string | null;
  sessionId: string | null;
  warehouseId: string | null;
}

export interface ActiveTerminalSessionSource {
  id: string;
  activeSessionId: string | null;
  defaultWarehouseId: string;
}

export interface SessionSyncDecision {
  next: SessionSyncSnapshot;
  shouldSyncStore: boolean;
  shouldClearCart: boolean;
}

/**
 * Determines whether Zustand terminal/session state needs syncing and
 * whether active cart items must be cleared due to terminal switch or
 * missing/closed operating session.
 */
export function resolveTerminalSessionSync(params: {
  previousTerminalId: string | null;
  currentStore: SessionSyncSnapshot;
  activeTerminal: ActiveTerminalSessionSource | null;
  cartItemCount: number;
}): SessionSyncDecision {
  const { previousTerminalId, currentStore, activeTerminal, cartItemCount } = params;

  const next: SessionSyncSnapshot = {
    terminalId: activeTerminal?.id ?? null,
    sessionId: activeTerminal?.activeSessionId ?? null,
    warehouseId: activeTerminal?.defaultWarehouseId ?? null,
  };

  const shouldSyncStore =
    next.terminalId !== currentStore.terminalId ||
    next.sessionId !== currentStore.sessionId ||
    next.warehouseId !== currentStore.warehouseId;

  const switchedTerminal =
    previousTerminalId !== null && next.terminalId !== previousTerminalId;
  const closedSessionWithItems = next.sessionId === null && cartItemCount > 0;

  return {
    next,
    shouldSyncStore,
    shouldClearCart: switchedTerminal || closedSessionWithItems,
  };
}
