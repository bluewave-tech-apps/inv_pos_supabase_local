export interface CountryDTO {
  id: number
  iso2: string
  iso3: string
  name: string
  phoneCode?: string | null
  isActive: boolean
}

export interface RegionDTO {
  id: string
  countryId: number
  parentRegionId?: string | null
  code: string
  name: string
  regionType: string
  isActive: boolean
}

export interface RegionTreeNode extends RegionDTO {
  children: RegionTreeNode[]
}

export interface AddressDTO {
  id: string
  countryId: number
  regionId?: string | null
  cityName?: string | null
  district?: string | null
  street?: string | null
  buildingNumber?: string | null
  floorNumber?: string | null
  apartmentNumber?: string | null
  postalCode?: string | null
  latitude?: number | null
  longitude?: number | null
  additionalInformation?: string | null
  createdAt: string
  updatedAt: string
}

