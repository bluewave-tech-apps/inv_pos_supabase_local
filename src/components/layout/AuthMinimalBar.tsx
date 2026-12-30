import { Check, ChevronDown, Languages, Laptop, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useUIStore } from '@/stores/ui.store'

/**
 * Minimal top utility bar rendered exclusively on unauthenticated `/auth/*`
 * and blocked `/tenant/*` status routes. Exposes only Language & Theme controls.
 */
export function AuthMinimalBar() {
  const { t } = useTranslation()
  const { language, changeLanguage } = useLanguage()
  const theme = useUIStore((state) => state.theme)
  const setTheme = useUIStore((state) => state.setTheme)

  return (
    <TooltipProvider delayDuration={200}>
      <header className="sticky top-0 z-40 flex h-14 w-full items-center justify-end px-4 sm:px-6 print:hidden">
        <div className="flex items-center gap-1.5 rounded-full border border-border apple-glass px-2 py-1">
          {/* Language Switcher Dropdown */}
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-foreground hover:bg-accent hover:text-primary-text"
                    aria-label={t('navbar.language')}
                  >
                    <Languages className="h-4 w-4 text-primary-text" aria-hidden="true" />
                    <span className="font-mono text-[11px] uppercase">{language}</span>
                    <ChevronDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{t('navbar.language')}</TooltipContent>
            </Tooltip>

            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuLabel>{t('navbar.language')}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => changeLanguage('en')}
                className="flex items-center justify-between"
              >
                <span>{t('navbar.english')}</span>
                {language === 'en' && <Check className="h-3.5 w-3.5 text-primary-text" />}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => changeLanguage('ar')}
                className="flex items-center justify-between"
              >
                <span>{t('navbar.arabic')}</span>
                {language === 'ar' && <Check className="h-3.5 w-3.5 text-primary-text" />}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Theme Toggler Dropdown */}
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 rounded-full text-foreground hover:bg-accent hover:text-primary-text"
                    aria-label={t('navbar.theme')}
                  >
                    {theme === 'light' ? (
                      <Sun className="h-4 w-4 text-primary-text" aria-hidden="true" />
                    ) : theme === 'dark' ? (
                      <Moon className="h-4 w-4 text-primary-text" aria-hidden="true" />
                    ) : (
                      <Laptop className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>{t('navbar.theme')}</TooltipContent>
            </Tooltip>

            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuLabel>{t('navbar.theme')}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setTheme('light')}
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Sun className="h-3.5 w-3.5 text-[var(--status-amber-text)]" />
                  <span>{t('navbar.light')}</span>
                </div>
                {theme === 'light' && <Check className="h-3.5 w-3.5 text-primary-text" />}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setTheme('dark')}
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Moon className="h-3.5 w-3.5 text-primary-text" />
                  <span>{t('navbar.dark')}</span>
                </div>
                {theme === 'dark' && <Check className="h-3.5 w-3.5 text-primary-text" />}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setTheme('system')}
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Laptop className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>{t('navbar.system')}</span>
                </div>
                {theme === 'system' && <Check className="h-3.5 w-3.5 text-primary-text" />}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    </TooltipProvider>
  )
}
