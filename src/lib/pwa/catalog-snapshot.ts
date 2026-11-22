/**
 * Offline POS Catalog & Customer Snapshot Store (IndexedDB)
 *
 * Persists lightweight snapshots of products, barcodes, prices, stock balances,
 * and customers per (companyId, branchId) so POS checkout and Stock Count
 * barcode scanning continue working seamlessly offline.
 *
 * Automatically purged on user logout via `purgeReadCachesOnLogout()`.
 */

import { idbGet, idbSet } from './idb'

export interface OfflineCatalogProduct {
  id: string
  sku: string
  barcode?: string | null
  name: string
  unitPrice: number
  taxRate?: number
  availableQty?: number
  categoryId?: string | null
  imageUrl?: string | null
}

export interface OfflineCatalogCustomer {
  id: string
  name: string
  phone?: string | null
  email?: string | null
  loyaltyPoints?: number
}

export interface OfflineCatalogSnapshot<T> {
  companyId: string
  branchId: string
  updatedAt: string
  items: T[]
}

function makeKey(companyId: string, branchId: string, kind: 'products' | 'customers'): string {
  return `${companyId}:${branchId}:${kind}`
}

export async function saveOfflineProductCatalog(
  companyId: string,
  branchId: string,
  items: OfflineCatalogProduct[]
): Promise<void> {
  const snapshot: OfflineCatalogSnapshot<OfflineCatalogProduct> = {
    companyId,
    branchId,
    updatedAt: new Date().toISOString(),
    items,
  }
  await idbSet('catalog_snapshots', makeKey(companyId, branchId, 'products'), snapshot)
}

export async function getOfflineProductCatalog(
  companyId: string,
  branchId: string
): Promise<OfflineCatalogSnapshot<OfflineCatalogProduct> | null> {
  const result = await idbGet<OfflineCatalogSnapshot<OfflineCatalogProduct>>(
    'catalog_snapshots',
    makeKey(companyId, branchId, 'products')
  )
  return result ?? null
}

export async function findOfflineProductByBarcode(
  companyId: string,
  branchId: string,
  barcodeOrSku: string
): Promise<OfflineCatalogProduct | null> {
  const snapshot = await getOfflineProductCatalog(companyId, branchId)
  if (!snapshot) return null
  const needle = barcodeOrSku.trim().toLowerCase()
  return (
    snapshot.items.find(
      (p) =>
        p.barcode?.toLowerCase() === needle ||
        p.sku.toLowerCase() === needle
    ) ?? null
  )
}

export async function saveOfflineCustomerCatalog(
  companyId: string,
  branchId: string,
  items: OfflineCatalogCustomer[]
): Promise<void> {
  const snapshot: OfflineCatalogSnapshot<OfflineCatalogCustomer> = {
    companyId,
    branchId,
    updatedAt: new Date().toISOString(),
    items,
  }
  await idbSet('catalog_snapshots', makeKey(companyId, branchId, 'customers'), snapshot)
}

export async function getOfflineCustomerCatalog(
  companyId: string,
  branchId: string
): Promise<OfflineCatalogSnapshot<OfflineCatalogCustomer> | null> {
  const result = await idbGet<OfflineCatalogSnapshot<OfflineCatalogCustomer>>(
    'catalog_snapshots',
    makeKey(companyId, branchId, 'customers')
  )
  return result ?? null
}
