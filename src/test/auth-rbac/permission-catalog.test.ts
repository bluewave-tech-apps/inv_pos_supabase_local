import { describe, it, expect } from 'vitest'
import { STANDARD_PERMISSIONS } from '@/modules/rbac/registry/permissions.catalog'
import { STANDARD_MODULES } from '@/modules/rbac/registry/modules.registry'

describe('Granular Permission Catalog Validation', () => {
  it('contains at least 50 granular permissions', () => {
    expect(STANDARD_PERMISSIONS.length).toBeGreaterThanOrEqual(50)
  })

  it('ensures all permission keys are unique', () => {
    const keys = STANDARD_PERMISSIONS.map((p) => p.key)
    const uniqueKeys = new Set(keys)
    expect(uniqueKeys.size).toBe(STANDARD_PERMISSIONS.length)
  })

  it('ensures all permission keys follow module.resource.action convention', () => {
    const pattern = /^[a-z_]+\.[a-z_]+\.[a-z_]+$/
    STANDARD_PERMISSIONS.forEach((p) => {
      expect(
        pattern.test(p.key),
        `Permission key "${p.key}" does not match module.resource.action pattern`
      ).toBe(true)

      const [mod, res, act] = p.key.split('.')
      expect(mod).toBe(p.moduleKey)
      expect(res).toBe(p.resource)
      expect(act).toBe(p.action)
    })
  })

  it('ensures every permission maps to an existing module in STANDARD_MODULES', () => {
    const moduleKeys = new Set(STANDARD_MODULES.map((m) => m.key))
    STANDARD_PERMISSIONS.forEach((p) => {
      expect(
        moduleKeys.has(p.moduleKey),
        `Permission "${p.key}" references unknown module "${p.moduleKey}"`
      ).toBe(true)
    })
  })

  it('ensures valid sensitivity levels', () => {
    const validSensitivities = new Set(['STANDARD', 'ELEVATED', 'SENSITIVE', 'CRITICAL'])
    STANDARD_PERMISSIONS.forEach((p) => {
      expect(validSensitivities.has(p.sensitivity)).toBe(true)
    })
  })
})

