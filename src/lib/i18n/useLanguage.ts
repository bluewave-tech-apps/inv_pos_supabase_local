import { useEffect, useState, useCallback } from 'react'
import i18n, { detectPreferredBrowserLanguage } from './index'

export type SupportedLanguage = 'en' | 'ar'

let hasSyncedBrowserLanguage = false

export function useLanguage() {
  const [currentLanguage, setCurrentLanguage] = useState<SupportedLanguage>(
    (i18n.language?.startsWith('ar') ? 'ar' : 'en') as SupportedLanguage,
  )

  const isRtl = currentLanguage === 'ar'

  const applyDirection = useCallback((lang: SupportedLanguage) => {
    if (typeof document !== 'undefined') {
      const root = document.documentElement
      const rtl = lang === 'ar'
      root.setAttribute('dir', rtl ? 'rtl' : 'ltr')
      root.setAttribute('lang', lang)
      if (rtl) {
        root.classList.add('rtl-layout')
      } else {
        root.classList.remove('rtl-layout')
      }
    }
  }, [])

  const changeLanguage = useCallback(
    async (lang: SupportedLanguage) => {
      await i18n.changeLanguage(lang)
      setCurrentLanguage(lang)
      applyDirection(lang)
      if (typeof window !== 'undefined') {
        localStorage.setItem('app_i18n_lang', lang)
      }
    },
    [applyDirection],
  )

  useEffect(() => {
    const handleLanguageChanged = (lng: string) => {
      const normalizedLang: SupportedLanguage = lng.startsWith('ar') ? 'ar' : 'en'
      setCurrentLanguage(normalizedLang)
      applyDirection(normalizedLang)
    }

    // Initial setup on mount: keep SSR/hydration in sync first, then apply saved/browser language
    const initialLang = (i18n.language?.startsWith('ar') ? 'ar' : 'en') as SupportedLanguage
    if (!hasSyncedBrowserLanguage) {
      hasSyncedBrowserLanguage = true
      const preferredLang = detectPreferredBrowserLanguage()
      if (preferredLang !== initialLang) {
        void i18n.changeLanguage(preferredLang)
      } else {
        applyDirection(initialLang)
      }
    } else {
      applyDirection(initialLang)
    }

    i18n.on('languageChanged', handleLanguageChanged)
    return () => {
      i18n.off('languageChanged', handleLanguageChanged)
    }
  }, [applyDirection])

  return {
    language: currentLanguage,
    isRtl,
    changeLanguage,
  }
}

