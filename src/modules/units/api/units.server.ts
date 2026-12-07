import { createServerFn } from '@tanstack/react-start'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { UnitsService } from '../services/units.service'
import {
  createUnitCategorySchema,
  createUnitOfMeasureSchema,
  convertQuantitySchema,
  convertQuantityByCodeSchema,
} from '../schemas/units.schema'

export const createUnitCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createUnitCategorySchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    return UnitsService.createCategory(data)
  })

export const listUnitCategoriesServerFn = createServerFn({ method: 'GET' })
  .validator((includeUnits: unknown) => (includeUnits !== undefined ? Boolean(includeUnits) : true))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    const categories = await UnitsService.listCategories(data)
    return categories.map((cat) => ({
      ...cat,
      units: cat.units
        ? cat.units.map((u) => ({
            ...u,
            factorToBase: u.factorToBase.toString(),
          }))
        : [],
    }))
  })

export const createUnitOfMeasureServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createUnitOfMeasureSchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    const res = await UnitsService.createUnit(data)
    return {
      ...res,
      factorToBase: res.factorToBase.toString(),
    }
  })

export const convertQuantityServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => convertQuantitySchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return UnitsService.convertQuantity(data)
  })

export const convertQuantityByCodeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => convertQuantityByCodeSchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return UnitsService.convertQuantityByCode(data)
  })

export const listUnitsServerFn = createServerFn({ method: 'GET' })
  .validator((categoryId: unknown) => (categoryId ? Number(categoryId) : undefined))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return UnitsService.listUnits(data)
  })
