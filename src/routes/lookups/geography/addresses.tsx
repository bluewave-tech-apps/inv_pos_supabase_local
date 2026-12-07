import React, { useState, useEffect, useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { MapPin, Navigation, Building2, Warehouse } from 'lucide-react'
import {
  listAddressesServerFn,
  listCountriesServerFn,
  getRegionTreeServerFn,
  createAddressServerFn,
  assignBranchAddressServerFn,
  assignWarehouseAddressServerFn,
  listAddressTypesServerFn,
} from '@/modules/geography/api/geography.server'
import { listBranchesServerFn } from '@/modules/organization/api/organization.server'
import { listWarehousesServerFn } from '@/modules/warehouse/api/warehouse.server'

export const Route = createFileRoute('/lookups/geography/addresses')({
  component: AddressesPage,
})

interface AddressRecord {
  id: string
  countryId: number
  countryName: string
  countryCode: string
  regionId: string | null
  regionName: string | null
  cityName: string | null
  district: string | null
  street: string | null
  buildingNumber: string | null
  floorNumber: string | null
  apartmentNumber: string | null
  postalCode: string | null
  latitude: number | null
  longitude: number | null
  additionalInformation: string | null
  createdAt?: string
}

function AddressesPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<AddressRecord[]>([])
  const [countries, setCountries] = useState<any[]>([])
  const [regions, setRegions] = useState<any[]>([])
  const [addressTypes, setAddressTypes] = useState<any[]>([])
  const [branches, setBranches] = useState<any[]>([])
  const [warehouses, setWarehouses] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    countryId: 1,
    regionId: '',
    cityName: '',
    district: '',
    street: '',
    buildingNumber: '',
    floorNumber: '',
    apartmentNumber: '',
    postalCode: '',
    latitude: '',
    longitude: '',
    additionalInformation: '',
    linkEntityType: 'none', // 'none' | 'branch' | 'warehouse'
    linkEntityId: '',
    linkAddressTypeId: 1,
    linkIsPrimary: true,
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const [addrList, cList, atList, bList, wList] = await Promise.all([
        listAddressesServerFn(),
        listCountriesServerFn({ data: true }),
        listAddressTypesServerFn({ data: true }),
        listBranchesServerFn({}),
        listWarehousesServerFn({}),
      ])

      setData(addrList)
      setCountries(cList)
      setAddressTypes(atList)
      setBranches(bList)
      setWarehouses(wList)

      if (cList.length > 0) {
        const tree = await getRegionTreeServerFn({ data: cList[0].id }).catch(() => [])
        setRegions(flattenRegions(tree))
      }
    } catch (err: any) {
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  const flattenRegions = (nodes: any[]): any[] => {
    let list: any[] = []
    for (const n of nodes) {
      list.push(n)
      if (n.children && n.children.length > 0) {
        list = list.concat(flattenRegions(n.children))
      }
    }
    return list
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleCountryChange = async (cId: number) => {
    setFormData((prev) => ({ ...prev, countryId: cId, regionId: '' }))
    try {
      const tree = await getRegionTreeServerFn({ data: cId })
      setRegions(flattenRegions(tree))
    } catch (err) {
      console.error(err)
    }
  }

  const handleOpenCreate = () => {
    setFormData({
      countryId: countries[0]?.id ?? 1,
      regionId: '',
      cityName: '',
      district: '',
      street: '',
      buildingNumber: '',
      floorNumber: '',
      apartmentNumber: '',
      postalCode: '',
      latitude: '',
      longitude: '',
      additionalInformation: '',
      linkEntityType: 'none',
      linkEntityId: '',
      linkAddressTypeId: addressTypes[0]?.id ?? 1,
      linkIsPrimary: true,
    })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      const lat = formData.latitude ? Number(formData.latitude) : null
      const lng = formData.longitude ? Number(formData.longitude) : null

      if (lat != null && (lat < -90 || lat > 90)) {
        throw new Error(t('lookups.pages.addresses.errLatRange'))
      }
      if (lng != null && (lng < -180 || lng > 180)) {
        throw new Error(t('lookups.pages.addresses.errLngRange'))
      }

      const created = await createAddressServerFn({
        data: {
          countryId: Number(formData.countryId),
          regionId: formData.regionId ? formData.regionId : null,
          cityName: formData.cityName ? formData.cityName.trim() : null,
          district: formData.district ? formData.district.trim() : null,
          street: formData.street ? formData.street.trim() : null,
          buildingNumber: formData.buildingNumber ? formData.buildingNumber.trim() : null,
          floorNumber: formData.floorNumber ? formData.floorNumber.trim() : null,
          apartmentNumber: formData.apartmentNumber ? formData.apartmentNumber.trim() : null,
          postalCode: formData.postalCode ? formData.postalCode.trim() : null,
          latitude: lat,
          longitude: lng,
          additionalInformation: formData.additionalInformation ? formData.additionalInformation.trim() : null,
        },
      })

      // Optional entity association
      if (formData.linkEntityType === 'branch' && formData.linkEntityId) {
        await assignBranchAddressServerFn({
          data: {
            entityId: formData.linkEntityId,
            addressId: created.id.toString(),
            addressTypeId: Number(formData.linkAddressTypeId),
            isPrimary: formData.linkIsPrimary,
          },
        })
      } else if (formData.linkEntityType === 'warehouse' && formData.linkEntityId) {
        await assignWarehouseAddressServerFn({
          data: {
            entityId: formData.linkEntityId,
            addressId: created.id.toString(),
            addressTypeId: Number(formData.linkAddressTypeId),
            isPrimary: formData.linkIsPrimary,
          },
        })
      }

      setIsDialogOpen(false)
      loadData()
    } catch (err: any) {
      setFormError(err?.message || t('lookups.pages.addresses.errSave'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<AddressRecord>[] = useMemo(() => [
    {
      header: `${t('lookups.pages.addresses.colCountry')} / ${t('lookups.pages.addresses.colRegion')}`,
      sortable: true,
      cell: (item) => (
        <div>
          <div className="font-semibold text-foreground flex items-center gap-1.5">
            <span className="font-mono text-xs text-amber-600 dark:text-amber-400">[{item.countryCode}]</span>
            {item.countryName}
          </div>
          {item.regionName && (
            <div className="text-[11px] text-muted-foreground">
              {item.regionName} &bull; {item.cityName}
            </div>
          )}
        </div>
      ),
    },
    {
      header: t('lookups.pages.addresses.colLine1'),
      cell: (item) => (
        <div className="text-xs">
          <div>
            {item.street || '—'} {item.buildingNumber ? t('lookups.pages.addresses.bldgPrefix', { num: item.buildingNumber }) : ''}
          </div>
          {(item.floorNumber || item.apartmentNumber || item.district) && (
            <div className="text-[11px] text-muted-foreground">
              {[
                item.district,
                item.floorNumber && t('lookups.pages.addresses.floorPrefix', { num: item.floorNumber }),
                item.apartmentNumber && t('lookups.pages.addresses.aptPrefix', { num: item.apartmentNumber }),
              ]
                .filter(Boolean)
                .join(', ')}
            </div>
          )}
        </div>
      ),
    },
    {
      header: t('lookups.pages.addresses.colPostal'),
      accessorKey: 'postalCode',
      cell: (item) => item.postalCode ? <span className="font-mono text-xs">{item.postalCode}</span> : <span className="text-muted-foreground">—</span>,
    },
    {
      header: t('lookups.pages.addresses.colGps'),
      cell: (item) => item.latitude != null && item.longitude != null ? (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
          <Navigation className="h-3 w-3 text-sky-500" />
          {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
        </span>
      ) : (
        <span className="text-muted-foreground italic text-[11px]">{t('lookups.pages.addresses.unmapped')}</span>
      ),
    },
    {
      header: t('lookups.pages.addressTypes.colDescription'),
      accessorKey: 'additionalInformation',
      cell: (item) => item.additionalInformation ? (
        <span className="text-[11px] text-muted-foreground line-clamp-1">{item.additionalInformation}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
    },
  ], [t])

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.addresses.title')}
        description={t('lookups.pages.addresses.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.geography') },
          { label: t('lookups.pages.addresses.title') },
        ]}
        actionLabel={t('lookups.pages.addresses.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.addresses.searchPlaceholder')}
        searchFields={['countryName', 'regionName', 'cityName', 'street', 'district', 'postalCode']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.addresses.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.addresses.dialogTitle')}
        description={t('lookups.pages.addresses.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.addresses.submitLabel')}
        maxWidth="lg"
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addresses.countryLabel')} <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.countryId}
              onChange={(e) => handleCountryChange(Number(e.target.value))}
              className="flex h-9 w-full rounded-md border border-border bg-white px-3 py-1 text-xs text-foreground shadow-xs"
            >
              {countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.iso2})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addresses.adminRegionOptional')}
            </label>
            <select
              value={formData.regionId}
              onChange={(e) => setFormData({ ...formData, regionId: e.target.value })}
              className="flex h-9 w-full rounded-md border border-border bg-white px-3 py-1 text-xs text-foreground shadow-xs"
            >
              <option value="">{t('lookups.pages.addresses.regionNone')}</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addresses.cityLabel')}
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.addresses.placeholderCity')}
              value={formData.cityName}
              onChange={(e) => setFormData({ ...formData, cityName: e.target.value })}
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addresses.districtLabel')}
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.addresses.placeholderDistrict')}
              value={formData.district}
              onChange={(e) => setFormData({ ...formData, district: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addresses.streetLabel')}
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.addresses.placeholderStreet')}
              value={formData.street}
              onChange={(e) => setFormData({ ...formData, street: e.target.value })}
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addresses.buildingLabel')}
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.addresses.placeholderBuilding')}
              value={formData.buildingNumber}
              onChange={(e) => setFormData({ ...formData, buildingNumber: e.target.value })}
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addresses.postalLabel')}
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.addresses.placeholderPostal')}
              value={formData.postalCode}
              onChange={(e) => setFormData({ ...formData, postalCode: e.target.value })}
              className="font-mono text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addresses.latLabel')}
            </label>
            <Input
              type="number"
              step="0.000001"
              min="-90"
              max="90"
              placeholder={t('lookups.pages.addresses.placeholderLat')}
              value={formData.latitude}
              onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
              className="font-mono text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addresses.lngLabel')}
            </label>
            <Input
              type="number"
              step="0.000001"
              min="-180"
              max="180"
              placeholder={t('lookups.pages.addresses.placeholderLng')}
              value={formData.longitude}
              onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
              className="font-mono text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addresses.landmarksLabel')}
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.addresses.placeholderLandmark')}
              value={formData.additionalInformation}
              onChange={(e) => setFormData({ ...formData, additionalInformation: e.target.value })}
              className="text-xs"
            />
          </div>

          {/* Optional Facility Association */}
          <div className="sm:col-span-2 p-3 rounded-lg border border-border bg-surface-subtle/70 space-y-3">
            <div className="text-xs font-bold text-foreground">
              {t('lookups.pages.addresses.associateTitle')}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">
                  {t('lookups.pages.addresses.targetEntityLabel')}
                </label>
                <select
                  value={formData.linkEntityType}
                  onChange={(e) => setFormData({ ...formData, linkEntityType: e.target.value, linkEntityId: '' })}
                  className="flex h-8 w-full rounded border border-border bg-card px-2 text-xs"
                >
                  <option value="none">{t('lookups.pages.addresses.entityNone')}</option>
                  <option value="branch">{t('lookups.pages.addresses.entityBranch')}</option>
                  <option value="warehouse">{t('lookups.pages.addresses.entityWarehouse')}</option>
                </select>
              </div>

              {formData.linkEntityType !== 'none' && (
                <>
                  <div>
                    <label className="block text-[11px] text-muted-foreground mb-1">
                      {t('lookups.pages.addresses.selectFacilityLabel')}
                    </label>
                    <select
                      value={formData.linkEntityId}
                      onChange={(e) => setFormData({ ...formData, linkEntityId: e.target.value })}
                      className="flex h-8 w-full rounded border border-border bg-card px-2 text-xs"
                    >
                      <option value="">{t('lookups.pages.addresses.selectFacilityOption')}</option>
                      {formData.linkEntityType === 'branch'
                        ? branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.branchCode})
                            </option>
                          ))
                        : warehouses.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.warehouseCode})
                            </option>
                          ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-muted-foreground mb-1">
                      {t('lookups.pages.addresses.addressRoleLabel')}
                    </label>
                    <select
                      value={formData.linkAddressTypeId}
                      onChange={(e) => setFormData({ ...formData, linkAddressTypeId: Number(e.target.value) })}
                      className="flex h-8 w-full rounded border border-border bg-card px-2 text-xs"
                    >
                      {addressTypes.map((at) => (
                        <option key={at.id} value={at.id}>
                          {at.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

