import { createJSONStorage, type StateStorage } from 'zustand/middleware'

const memoryStore = new Map<string, string>()

const safeMemoryStorage: StateStorage = {
  getItem: (name: string): string | null => {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(name)
    }
    return memoryStore.get(name) ?? null
  },
  setItem: (name: string, value: string): void => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(name, value)
    } else {
      memoryStore.set(name, value)
    }
  },
  removeItem: (name: string): void => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(name)
    } else {
      memoryStore.delete(name)
    }
  },
}

export const safeJSONStorage = createJSONStorage(() => safeMemoryStorage)
