import { createServerFn } from '@tanstack/react-start'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { GeographyService } from '../services/geography.service'
import {
  createCountrySchema,
  createRegionSchema,
  createAddressSchema,
  assignEntityAddressSchema,
} from '../schemas/geography.schema'

export const createCountryServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createCountrySchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    return GeographyService.createCountry(data)
  })

export const listCountriesServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : true))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return GeographyService.listCountries(data)
  })

export const createRegionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createRegionSchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    return GeographyService.createRegion(data)
  })

export const getRegionTreeServerFn = createServerFn({ method: 'GET' })
  .validator((countryId: unknown) => Number(countryId))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return GeographyService.getRegionTree(data)
  })

export const createAddressServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createAddressSchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    const addr = await GeographyService.createAddress(data)
    return {
      ...addr,
      latitude: addr.latitude ? Number(addr.latitude) : null,
      longitude: addr.longitude ? Number(addr.longitude) : null,
    }
  })

export const assignBranchAddressServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => assignEntityAddressSchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'organization.branch.update' })
    return GeographyService.assignBranchAddress(data)
  })

export const assignWarehouseAddressServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => assignEntityAddressSchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'warehouses.warehouse.update' })
    return GeographyService.assignWarehouseAddress(data)
  })

export const listAddressTypesServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : undefined))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext()
    return GeographyService.listAddressTypes(data)
  })

export const createAddressTypeServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({ requiredPermission: 'system.settings.view' })
    return GeographyService.createAddressType(data)
  })

export const listAddressesServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    await requireAuthenticatedContext()
    return GeographyService.listAddresses()
  })
