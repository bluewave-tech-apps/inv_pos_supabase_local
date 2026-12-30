import { createFileRoute } from '@tanstack/react-router'
import {
  Check,
  Laptop,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sun,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { requirePermission } from '@/modules/rbac/utils/route-guards'
import { useUIStore } from '@/stores/ui.store'

export const Route = createFileRoute('/admin/settings')({
  beforeLoad: async () => {
    await requirePermission('system.settings.view', '/admin/settings')
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('admin:seo.settingsTitle', 'System Configuration | Enterprise POS & Inventory'),
      description: i18n.t(
        'admin:seo.settingsDesc',
        'Configure display appearance, layout density, sidebar defaults, and inspect runtime engine settings.',
      ),
    }),
  }),
  component: AdminSettingsPage,
})

function AdminSettingsPage() {
  const { t } = useTranslation()
  const [mounted, setMounted] = useState(false)
  const store = useUIStore()

  useEffect(() => {
    setMounted(true)
  }, [])

  // Gate persisted client UI preferences behind mounted to prevent SSR hydration mismatch
  const theme = mounted ? store.theme : 'system'
  const resolvedTheme = mounted ? store.resolvedTheme : 'light'
  const layoutDensity = mounted ? store.layoutDensity : 'comfortable'
  const contentWidth = mounted ? store.contentWidth : 'contained'
  const isSidebarCollapsed = mounted ? store.isSidebarCollapsed : false

  const resolvedThemeLabel =
    resolvedTheme === 'dark' ? t('admin.settings.dark') : t('admin.settings.light')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          {t('admin.settings.title')}
        </h1>
        <p className="text-xs text-muted-foreground">{t('admin.settings.subtitle')}</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Display & UI Layout Preferences Card */}
        <Card className="border border-border bg-card">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-amber-500 dark:text-amber-400" />
                <CardTitle className="text-foreground">{t('admin.settings.displayCard')}</CardTitle>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={store.resetLayoutConfig}
                className="h-7 text-xs text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 flex items-center gap-1"
              >
                <RotateCcw className="h-3 w-3" />
                {t('admin.settings.resetDefaults')}
              </Button>
            </div>
            <CardDescription className="text-muted-foreground">
              {t('admin.settings.displayCardDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Theme Mode Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('admin.settings.themeTitle')} ({t('admin.settings.themeActive')}:{' '}
                {resolvedThemeLabel})
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => store.setTheme('light')}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border p-3 text-xs font-medium transition-all ${
                    theme === 'light'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300 shadow-xs'
                      : 'border-border bg-surface-subtle/50 text-muted-foreground hover:bg-secondary/70'
                  }`}
                >
                  <Sun className="h-4 w-4 text-amber-500" />
                  <span>{t('admin.settings.light')}</span>
                  {theme === 'light' && (
                    <Check className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => store.setTheme('dark')}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border p-3 text-xs font-medium transition-all ${
                    theme === 'dark'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300 shadow-xs'
                      : 'border-border bg-surface-subtle/50 text-muted-foreground hover:bg-secondary/70'
                  }`}
                >
                  <Moon className="h-4 w-4 text-sky-500" />
                  <span>{t('admin.settings.dark')}</span>
                  {theme === 'dark' && (
                    <Check className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => store.setTheme('system')}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border p-3 text-xs font-medium transition-all ${
                    theme === 'system'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300 shadow-xs'
                      : 'border-border bg-surface-subtle/50 text-muted-foreground hover:bg-secondary/70'
                  }`}
                >
                  <Laptop className="h-4 w-4 text-muted-foreground" />
                  <span>{t('admin.settings.system')}</span>
                  {theme === 'system' && (
                    <Check className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Layout Density Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('admin.settings.densityTitle')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => store.setLayoutDensity('comfortable')}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                    layoutDensity === 'comfortable'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300'
                      : 'border-border bg-surface-subtle/50 text-muted-foreground hover:bg-secondary/70'
                  }`}
                >
                  <span>{t('admin.settings.densityComfortable')}</span>
                  {layoutDensity === 'comfortable' && (
                    <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => store.setLayoutDensity('compact')}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                    layoutDensity === 'compact'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300'
                      : 'border-border bg-surface-subtle/50 text-muted-foreground hover:bg-secondary/70'
                  }`}
                >
                  <span>{t('admin.settings.densityCompact')}</span>
                  {layoutDensity === 'compact' && (
                    <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Content Container Width */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('admin.settings.widthTitle')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => store.setContentWidth('contained')}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                    contentWidth === 'contained'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300'
                      : 'border-border bg-surface-subtle/50 text-muted-foreground hover:bg-secondary/70'
                  }`}
                >
                  <span>{t('admin.settings.widthConstrained')}</span>
                  {contentWidth === 'contained' && (
                    <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => store.setContentWidth('full')}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                    contentWidth === 'full'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300'
                      : 'border-border bg-surface-subtle/50 text-muted-foreground hover:bg-secondary/70'
                  }`}
                >
                  <span>{t('admin.settings.widthFull')}</span>
                  {contentWidth === 'full' && (
                    <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Sidebar Collapse Toggle */}
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div className="space-y-0.5">
                <div className="text-xs font-medium text-foreground">
                  {t('admin.settings.sidebarTitle')}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {isSidebarCollapsed
                    ? t('admin.settings.sidebarCollapsed')
                    : t('admin.settings.sidebarExpanded')}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={store.toggleSidebarCollapse}
                className="flex items-center gap-1.5 border-border bg-secondary text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-secondary/80"
              >
                {isSidebarCollapsed ? (
                  <>
                    <PanelLeftOpen className="h-3.5 w-3.5 text-amber-500 rtl:rotate-180" />
                    {t('admin.settings.expandSidebar')}
                  </>
                ) : (
                  <>
                    <PanelLeftClose className="h-3.5 w-3.5 text-amber-500 rtl:rotate-180" />
                    {t('admin.settings.collapseSidebar')}
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Database & Engine Environment Card */}
        <Card className="border border-border bg-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Settings className="h-4 w-4 text-amber-500 dark:text-amber-400" />
              <CardTitle className="text-foreground">{t('admin.settings.envCard')}</CardTitle>
            </div>
            <CardDescription className="text-muted-foreground">
              {t('admin.settings.envCardDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-3 rounded-lg border border-border bg-surface-subtle space-y-1">
              <div className="text-xs font-semibold text-foreground">
                {t('admin.settings.prismaEngine')}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {t('admin.settings.prismaDetails')}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-border bg-surface-subtle space-y-1">
              <div className="text-xs font-semibold text-foreground">
                {t('admin.settings.edaEngine')}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {t('admin.settings.edaDetails')}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-border bg-surface-subtle space-y-1">
              <div className="text-xs font-semibold text-foreground">
                {t('admin.settings.supabaseEngine')}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {t('admin.settings.supabaseDetails')}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-border bg-surface-subtle space-y-1">
              <div className="text-xs font-semibold text-foreground">
                {t('admin.settings.pgbouncerEngine')}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {t('admin.settings.pgbouncerDetails')}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
