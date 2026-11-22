/**
 * Custom PWA Install Button & iOS Safari Instructions Modal
 */

import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Share, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export function PwaInstallButton() {
  const { t } = useTranslation('pwa')
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(false)
  const [isIos, setIsIos] = useState(false)
  const [showIosModal, setShowIosModal] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    setIsInstalled(standalone)

    const ua = window.navigator.userAgent.toLowerCase()
    const iosDevice = /iphone|ipad|ipod/.test(ua) && !('MSStream' in window)
    setIsIos(iosDevice)

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }

    const handleInstalled = () => {
      setIsInstalled(true)
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  if (isInstalled || (!deferredPrompt && !isIos)) {
    return null
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null)
      }
      return
    }
    if (isIos) {
      setShowIosModal(true)
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={handleInstallClick}
        className="hidden sm:inline-flex h-8 gap-1.5 border-amber-500/40 bg-amber-500/10 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
      >
        <Download className="h-3.5 w-3.5" />
        <span>{t('install.button', 'Install App')}</span>
      </Button>

      <Dialog open={showIosModal} onOpenChange={setShowIosModal}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-amber-500" />
              {t('install.iosTitle', 'Install InvPOS on iOS')}
            </DialogTitle>
            <DialogDescription>
              {t(
                'install.iosDescription',
                'Install this app on your home screen for full-screen POS and offline support.'
              )}
            </DialogDescription>
          </DialogHeader>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li className="flex items-center gap-1.5">
              <span>{t('install.iosStep1', 'Tap the Share button in Safari')}</span>
              <Share className="inline h-4 w-4 text-foreground" />
            </li>
            <li>{t('install.iosStep2', 'Scroll down and tap "Add to Home Screen"')}</li>
            <li>{t('install.iosStep3', 'Tap "Add" in the top-right corner')}</li>
          </ol>
        </DialogContent>
      </Dialog>
    </>
  )
}
