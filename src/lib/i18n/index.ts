import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import enTranslations from './locales/en.json'
import arTranslations from './locales/ar.json'
import enSalesChannels from '@/locales/en/sales-channels.json'
import arSalesChannels from '@/locales/ar/sales-channels.json'
import enSales from '@/locales/en/sales.json'
import arSales from '@/locales/ar/sales.json'
import enRefunds from '@/locales/en/refunds.json'
import arRefunds from '@/locales/ar/refunds.json'

const resources = {
  en: {
    translation: {
      ...enTranslations,
      salesChannels: enSalesChannels,
      sales: enSales,
      refunds: enRefunds,
    },
    'sales-channels': enSalesChannels,
    sales: enSales,
    refunds: enRefunds,
  },
  ar: {
    translation: {
      ...arTranslations,
      salesChannels: arSalesChannels,
      sales: arSales,
      refunds: arRefunds,
    },
    'sales-channels': arSalesChannels,
    sales: arSales,
    refunds: arRefunds,
  },
}

if (!i18n.isInitialized) {
  i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      resources,
      fallbackLng: 'en',
      supportedLngs: ['en', 'ar'],
      interpolation: {
        escapeValue: false,
      },
      detection: {
        order: ['localStorage', 'navigator'],
        lookupLocalStorage: 'app_i18n_lang',
        caches: ['localStorage'],
      },
      react: {
        useSuspense: false,
      },
    })
}

export default i18n

