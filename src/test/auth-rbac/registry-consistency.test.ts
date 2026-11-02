import { describe, it, expect } from 'vitest'
import { STANDARD_MODULES } from '@/modules/rbac/registry/modules.registry'
import { STANDARD_SCREENS } from '@/modules/rbac/registry/screens.registry'

describe('Registry Consistency & Integrity Verification', () => {
  it('contains exactly 19 standard business modules', () => {
    expect(STANDARD_MODULES.length).toBe(19)
  })

  it('ensures all module keys are unique and non-empty', () => {
    const keys = STANDARD_MODULES.map((m) => m.key)
    const uniqueKeys = new Set(keys)
    expect(uniqueKeys.size).toBe(STANDARD_MODULES.length)
    keys.forEach((k) => expect(k.length).toBeGreaterThan(0))
  })

  it('ensures all screens map to an existing registered module', () => {
    const validModuleKeys = new Set(STANDARD_MODULES.map((m) => m.key))
    STANDARD_SCREENS.forEach((screen) => {
      expect(
        validModuleKeys.has(screen.moduleKey),
        `Screen "${screen.key}" points to unknown module "${screen.moduleKey}"`
      ).toBe(true)
    })
  })

  it('ensures all screens have valid route paths starting with slash', () => {
    STANDARD_SCREENS.forEach((screen) => {
      expect(screen.routePath.startsWith('/')).toBe(true)
    })
  })

  it('ensures all required permission keys adhere to module.resource.action pattern', () => {
    const permissionPattern = /^[a-z_]+\.[a-z_]+\.[a-z_]+$/
    STANDARD_SCREENS.forEach((screen) => {
      expect(
        permissionPattern.test(screen.requiredPermissionKey),
        `Permission key "${screen.requiredPermissionKey}" on screen "${screen.key}" does not match module.resource.action pattern`
      ).toBe(true)
    })
  })

  it('ensures screen keys are unique', () => {
    const screenKeys = STANDARD_SCREENS.map((s) => s.key)
    const uniqueScreenKeys = new Set(screenKeys)
    expect(uniqueScreenKeys.size).toBe(STANDARD_SCREENS.length)
  })
})

