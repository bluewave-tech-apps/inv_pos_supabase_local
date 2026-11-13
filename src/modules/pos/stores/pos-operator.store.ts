/**
 * POS Active Operator, Terminal Selection & PIN Lock Zustand Store
 * Feature: 014-pos-management-module (US2: T027)
 */

import { create } from 'zustand'
import type { PosAssignedTerminalOptionDto } from '../services/pos-employee.service'

export interface PosOperatorSessionState {
  activeTerminal: PosAssignedTerminalOptionDto | null
  activeWarehouseId: string | null
  operatorEmployeeId: string | null
  operatorName: string | null
  operatorNumber: string | null
  pinVerifiedAt: string | null
  isLocked: boolean
  activeRegisterSessionId: string | null
  activePosSessionId: string | null

  setActiveTerminal: (terminal: PosAssignedTerminalOptionDto) => void
  setActiveWarehouseId: (warehouseId: string) => void
  setOperatorVerified: (params: {
    employeeId: string
    employeeName: string
    employeeNumber?: string | null
    verifiedAt?: string
  }) => void
  setSessionIds: (params: {
    registerSessionId?: string | null
    posSessionId?: string | null
  }) => void
  lockTerminal: () => void
  clearOperatorSession: () => void
}

const STORAGE_KEY = 'pos_operator_context_v1'

function loadInitialContext(): Partial<
  Pick<
    PosOperatorSessionState,
    | 'activeTerminal'
    | 'activeWarehouseId'
    | 'operatorEmployeeId'
    | 'operatorName'
    | 'operatorNumber'
    | 'pinVerifiedAt'
    | 'isLocked'
    | 'activeRegisterSessionId'
    | 'activePosSessionId'
  >
> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

function persistContext(state: PosOperatorSessionState) {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        activeTerminal: state.activeTerminal,
        activeWarehouseId: state.activeWarehouseId,
        operatorEmployeeId: state.operatorEmployeeId,
        operatorName: state.operatorName,
        operatorNumber: state.operatorNumber,
        pinVerifiedAt: state.pinVerifiedAt,
        isLocked: state.isLocked,
        activeRegisterSessionId: state.activeRegisterSessionId,
        activePosSessionId: state.activePosSessionId,
      })
    )
  } catch {
    // Ignore storage quota or SSR sandbox restrictions
  }
}

const initial = loadInitialContext()

export const usePosOperatorStore = create<PosOperatorSessionState>((set, get) => ({
  activeTerminal: initial.activeTerminal ?? null,
  activeWarehouseId:
    initial.activeWarehouseId ?? initial.activeTerminal?.assignedWarehouseId ?? null,
  operatorEmployeeId: initial.operatorEmployeeId ?? null,
  operatorName: initial.operatorName ?? null,
  operatorNumber: initial.operatorNumber ?? null,
  pinVerifiedAt: initial.pinVerifiedAt ?? null,
  isLocked: initial.isLocked ?? false,
  activeRegisterSessionId: initial.activeRegisterSessionId ?? null,
  activePosSessionId: initial.activePosSessionId ?? null,

  setActiveTerminal: (terminal) => {
    set({
      activeTerminal: terminal,
      activeWarehouseId: terminal.assignedWarehouseId,
    })
    persistContext(get())
  },

  setActiveWarehouseId: (warehouseId) => {
    set({ activeWarehouseId: warehouseId })
    persistContext(get())
  },

  setOperatorVerified: ({ employeeId, employeeName, employeeNumber, verifiedAt }) => {
    set({
      operatorEmployeeId: employeeId,
      operatorName: employeeName,
      operatorNumber: employeeNumber ?? null,
      pinVerifiedAt: verifiedAt ?? new Date().toISOString(),
      isLocked: false,
    })
    persistContext(get())
  },

  setSessionIds: ({ registerSessionId, posSessionId }) => {
    set((prev) => ({
      activeRegisterSessionId:
        registerSessionId !== undefined ? registerSessionId : prev.activeRegisterSessionId,
      activePosSessionId:
        posSessionId !== undefined ? posSessionId : prev.activePosSessionId,
    }))
    persistContext(get())
  },

  lockTerminal: () => {
    set({ isLocked: true })
    persistContext(get())
  },

  clearOperatorSession: () => {
    set({
      activeTerminal: null,
      activeWarehouseId: null,
      operatorEmployeeId: null,
      operatorName: null,
      operatorNumber: null,
      pinVerifiedAt: null,
      isLocked: false,
      activeRegisterSessionId: null,
      activePosSessionId: null,
    })
    persistContext(get())
  },
}))

