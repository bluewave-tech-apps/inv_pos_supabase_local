import { createServerFn } from '@tanstack/react-start'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { logSecurityEvent } from '@/modules/rbac/services/audit.server'
import { UnitsService } from '../services/units.service'
import {
  createUnitCategorySchema,
  createUnitOfMeasureSchema,
  unitIdSchema,
  updateUnitOfMeasureSchema,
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

export const getUnitByIdServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => {
    if (typeof data === 'string' || typeof data === 'number' || typeof data === 'bigint') {
      return unitIdSchema.parse({ unitId: data })
    }
    return unitIdSchema.parse(data)
  })
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return UnitsService.getUnitById(data.unitId)
  })

export const updateUnitOfMeasureServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateUnitOfMeasureSchema.parse(data))
  .handler(async ({ data }) => {
    const auth = await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    const { before, after } = await UnitsService.updateUnit(data)

    await logSecurityEvent({
      actorAuthId: auth.authUserId,
      actorEmployeeId: auth.employeeId.toString(),
      eventType: 'UNIT_OF_MEASURE_UPDATED',
      targetEntityType: 'UNIT_OF_MEASURE',
      targetEntityId: after.id.toString(),
      oldValues: {
        categoryId: before.categoryId,
        code: before.code,
        name: before.name,
        symbol: before.symbol,
        isBaseUnit: before.isBaseUnit,
        factorToBase: before.factorToBase.toString(),
        decimalPlaces: before.decimalPlaces,
        isActive: before.isActive,
      },
      newValues: {
        categoryId: after.categoryId,
        code: after.code,
        name: after.name,
        symbol: after.symbol,
        isBaseUnit: after.isBaseUnit,
        factorToBase: after.factorToBase.toString(),
        decimalPlaces: after.decimalPlaces,
        isActive: after.isActive,
      },
    })

    return {
      id: after.id.toString(),
      categoryId: after.categoryId,
      categoryName: after.category.name,
      code: after.code,
      name: after.name,
      symbol: after.symbol,
      isBaseUnit: after.isBaseUnit,
      factorToBase: after.factorToBase.toString(),
      decimalPlaces: after.decimalPlaces,
      isActive: after.isActive,
      createdAt: after.createdAt.toISOString(),
      updatedAt: after.updatedAt.toISOString(),
    }
  })
