import { useEffect, useCallback, useSyncExternalStore } from 'react'
import i18n, { detectPreferredBrowserLanguage } from './index'

export type SupportedLanguage = 'en' | 'ar'

let hasSyncedBrowserLanguage = false

function getClientLanguageSnapshot(): SupportedLanguage {
  return i18n.language?.startsWith('ar') ? 'ar' : 'en'
}

function getServerLanguageSnapshot(): SupportedLanguage {
  return 'en'
}

function subscribeLanguage(onStoreChange: () => void): () => void {
  i18n.on('languageChanged', onStoreChange)
  return () => {
    i18n.off('languageChanged', onStoreChange)
  }
}

export function useLanguage() {
  const currentLanguage = useSyncExternalStore(
    subscribeLanguage,
    getClientLanguageSnapshot,
    getServerLanguageSnapshot,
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
      applyDirection(lang)
      if (typeof window !== 'undefined') {
        localStorage.setItem('app_i18n_lang', lang)
      }
    },
    [applyDirection],
  )

  useEffect(() => {
    // Initial setup on mount: keep SSR/hydration in sync first, then apply saved/browser language
    if (!hasSyncedBrowserLanguage) {
      hasSyncedBrowserLanguage = true
      const preferredLang = detectPreferredBrowserLanguage()
      if (preferredLang !== currentLanguage) {
        void i18n.changeLanguage(preferredLang)
        return
      }
    }
    applyDirection(currentLanguage)
  }, [currentLanguage, applyDirection])

  return {
    language: currentLanguage,
    isRtl,
    changeLanguage,
  }
}
