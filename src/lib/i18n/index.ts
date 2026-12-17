import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import enTranslations from './locales/en.json'
import arTranslations from './locales/ar.json'

import enAdmin from '@/locales/en/admin.json'
import arAdmin from '@/locales/ar/admin.json'
import enAuth from '@/locales/en/auth.json'
import arAuth from '@/locales/ar/auth.json'
import enCustomers from '@/locales/en/customers.json'
import arCustomers from '@/locales/ar/customers.json'
import enDocuments from '@/locales/en/documents.json'
import arDocuments from '@/locales/ar/documents.json'
import enEmployees from '@/locales/en/employees.json'
import arEmployees from '@/locales/ar/employees.json'
import enFinance from '@/locales/en/finance.json'
import arFinance from '@/locales/ar/finance.json'
import enFulfillment from '@/locales/en/fulfillment.json'
import arFulfillment from '@/locales/ar/fulfillment.json'
import enInventory from '@/locales/en/inventory.json'
import arInventory from '@/locales/ar/inventory.json'
import enOrganization from '@/locales/en/organization.json'
import arOrganization from '@/locales/ar/organization.json'
import enPayments from '@/locales/en/payments.json'
import arPayments from '@/locales/ar/payments.json'
import enPos from '@/locales/en/pos.json'
import arPos from '@/locales/ar/pos.json'
import enPricing from '@/locales/en/pricing.json'
import arPricing from '@/locales/ar/pricing.json'
import enProducts from '@/locales/en/products.json'
import arProducts from '@/locales/ar/products.json'
import enPromotions from '@/locales/en/promotions.json'
import arPromotions from '@/locales/ar/promotions.json'
import enPurchasing from '@/locales/en/purchasing.json'
import arPurchasing from '@/locales/ar/purchasing.json'
import enRbac from '@/locales/en/rbac.json'
import arRbac from '@/locales/ar/rbac.json'
import enRefunds from '@/locales/en/refunds.json'
import arRefunds from '@/locales/ar/refunds.json'
import enReturns from '@/locales/en/returns.json'
import arReturns from '@/locales/ar/returns.json'
import enSales from '@/locales/en/sales.json'
import arSales from '@/locales/ar/sales.json'
import enSalesChannels from '@/locales/en/sales-channels.json'
import arSalesChannels from '@/locales/ar/sales-channels.json'
import enStockBalance from '@/locales/en/stock-balance.json'
import arStockBalance from '@/locales/ar/stock-balance.json'
import enStockCount from '@/locales/en/stock-count.json'
import arStockCount from '@/locales/ar/stock-count.json'
import enStores from '@/locales/en/stores.json'
import arStores from '@/locales/ar/stores.json'
import enTaxes from '@/locales/en/taxes.json'
import arTaxes from '@/locales/ar/taxes.json'
import enSuppliers from '@/locales/en/suppliers.json'
import arSuppliers from '@/locales/ar/suppliers.json'
import enTransactions from '@/locales/en/transactions.json'
import arTransactions from '@/locales/ar/transactions.json'
import enTransfers from '@/locales/en/transfers.json'
import arTransfers from '@/locales/ar/transfers.json'
import enUnits from '@/locales/en/units.json'
import arUnits from '@/locales/ar/units.json'
import enWarehouse from '@/locales/en/warehouse.json'
import arWarehouse from '@/locales/ar/warehouse.json'
import enPwa from '@/locales/en/pwa.json'
import arPwa from '@/locales/ar/pwa.json'
import enTenant from '@/locales/en/tenant.json'
import arTenant from '@/locales/ar/tenant.json'

const resources = {
  en: {
    translation: {
      ...enTranslations,
      admin: enAdmin,
      auth: enAuth,
      customers: enCustomers,
      documents: enDocuments,
      employees: { ...(enTranslations.employees || {}), ...enEmployees },
      finance: enFinance,
      fulfillment: enFulfillment,
      inventory: { ...(enTranslations.inventory || {}), ...enInventory },
      organization: enOrganization,
      payments: enPayments,
      pos: { ...(enTranslations.pos || {}), ...enPos },
      pricing: enPricing,
      products: {
        ...(enTranslations.products || {}),
        ...enProducts,
        importExport: {
          ...(enTranslations.products?.importExport || {}),
          ...(enProducts.importExport || {}),
        },
      },
      promotions: enPromotions,
      purchasing: enPurchasing,
      rbac: enRbac,
      refunds: enRefunds,
      returns: enReturns,
      sales: enSales,
      salesChannels: enSalesChannels,
      stockBalance: enStockBalance,
      stockCount: { ...(enTranslations.stockCount || {}), ...enStockCount },
      stores: enStores,
      suppliers: enSuppliers,
      taxes: enTaxes,
      transactions: { ...(enTranslations.transactions || {}), ...enTransactions },
      transfers: enTransfers,
      units: enUnits,
      warehouse: enWarehouse,
    },
    admin: enAdmin,
    auth: enAuth,
    customers: enCustomers,
    documents: enDocuments,
    employees: enEmployees,
    finance: enFinance,
    fulfillment: enFulfillment,
    inventory: enInventory,
    organization: enOrganization,
    payments: enPayments,
    pos: enPos,
    pricing: enPricing,
    products: enProducts,
    promotions: enPromotions,
    purchasing: enPurchasing,
    rbac: enRbac,
    security: enRbac,
    refunds: enRefunds,
    returns: enReturns,
    sales: enSales,
    'sales-channels': enSalesChannels,
    salesChannels: enSalesChannels,
    'stock-balance': enStockBalance,
    stockBalance: enStockBalance,
    'stock-count': enStockCount,
    stockCount: enStockCount,
    stores: enStores,
    suppliers: enSuppliers,
    taxes: enTaxes,
    transactions: enTransactions,
    transfers: enTransfers,
    units: enUnits,
    warehouse: enWarehouse,
    pwa: enPwa,
    tenant: enTenant,
  },
  ar: {
    translation: {
      ...arTranslations,
      admin: arAdmin,
      auth: arAuth,
      customers: arCustomers,
      documents: arDocuments,
      employees: { ...(arTranslations.employees || {}), ...arEmployees },
      finance: arFinance,
      fulfillment: arFulfillment,
      inventory: { ...(arTranslations.inventory || {}), ...arInventory },
      organization: arOrganization,
      payments: arPayments,
      pos: { ...(arTranslations.pos || {}), ...arPos },
      pricing: arPricing,
      products: {
        ...(arTranslations.products || {}),
        ...arProducts,
        importExport: {
          ...(arTranslations.products?.importExport || {}),
          ...(arProducts.importExport || {}),
        },
      },
      promotions: arPromotions,
      purchasing: arPurchasing,
      rbac: arRbac,
      refunds: arRefunds,
      returns: arReturns,
      sales: arSales,
      salesChannels: arSalesChannels,
      stockBalance: arStockBalance,
      stockCount: { ...(arTranslations.stockCount || {}), ...arStockCount },
      stores: arStores,
      suppliers: arSuppliers,
      taxes: arTaxes,
      transactions: { ...(arTranslations.transactions || {}), ...arTransactions },
      transfers: arTransfers,
      units: arUnits,
      warehouse: arWarehouse,
    },
    admin: arAdmin,
    auth: arAuth,
    customers: arCustomers,
    documents: arDocuments,
    employees: arEmployees,
    finance: arFinance,
    fulfillment: arFulfillment,
    inventory: arInventory,
    organization: arOrganization,
    payments: arPayments,
    pos: arPos,
    pricing: arPricing,
    products: arProducts,
    promotions: arPromotions,
    purchasing: arPurchasing,
    rbac: arRbac,
    security: arRbac,
    refunds: arRefunds,
    returns: arReturns,
    sales: arSales,
    'sales-channels': arSalesChannels,
    salesChannels: arSalesChannels,
    'stock-balance': arStockBalance,
    stockBalance: arStockBalance,
    'stock-count': arStockCount,
    stockCount: arStockCount,
    stores: arStores,
    suppliers: arSuppliers,
    taxes: arTaxes,
    transactions: arTransactions,
    transfers: arTransfers,
    units: arUnits,
    warehouse: arWarehouse,
    pwa: arPwa,
    tenant: arTenant,
  },
}

if (!i18n.isInitialized) {
  i18n
    .use(initReactI18next)
    .init({
      resources,
      lng: 'en',
      fallbackLng: 'en',
      supportedLngs: ['en', 'ar'],
      interpolation: {
        escapeValue: false,
      },
      react: {
        useSuspense: false,
      },
    })
}

export function detectPreferredBrowserLanguage(): 'en' | 'ar' {
  if (typeof window === 'undefined') {
    return 'en'
  }
  try {
    const saved = window.localStorage?.getItem('app_i18n_lang')
    if (saved === 'ar' || saved === 'en') {
      return saved
    }
  } catch {
    // Ignore storage access restrictions
  }
  const browserLang = window.navigator?.language?.toLowerCase() ?? ''
  return browserLang.startsWith('ar') ? 'ar' : 'en'
}

export default i18n
