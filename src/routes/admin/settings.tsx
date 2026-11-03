import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Settings,
  Save,
  Sun,
  Moon,
  Laptop,
  SlidersHorizontal,
  RotateCcw,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import { useUIStore } from '@/stores/ui.store'

export const Route = createFileRoute('/admin/settings')({
  component: AdminSettingsPage,
})

function AdminSettingsPage() {
  const { t } = useTranslation()
  const {
    theme,
    resolvedTheme,
    setTheme,
    layoutDensity,
    setLayoutDensity,
    contentWidth,
    setContentWidth,
    isSidebarCollapsed,
    toggleSidebarCollapse,
    resetLayoutConfig,
  } = useUIStore()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t('admin.settings.title')}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('admin.settings.subtitle')}
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Display & UI Layout Preferences Card */}
        <Card className="border border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622]">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-amber-500 dark:text-amber-400" />
                <CardTitle className="text-slate-900 dark:text-white">
                  {t('admin.settings.displayCard')}
                </CardTitle>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={resetLayoutConfig}
                className="h-7 text-xs text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 flex items-center gap-1"
              >
                <RotateCcw className="h-3 w-3" />
                {t('admin.settings.resetDefaults')}
              </Button>
            </div>
            <CardDescription className="text-slate-500 dark:text-slate-400">
              {t('admin.settings.displayCardDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Theme Mode Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('admin.settings.themeTitle')} ({t('admin.settings.themeActive')}: {resolvedTheme.toUpperCase()})
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border p-3 text-xs font-medium transition-all ${
                    theme === 'light'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300 shadow-xs'
                      : 'border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0b0e14]/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161d2c]'
                  }`}
                >
                  <Sun className="h-4 w-4 text-amber-500" />
                  <span>{t('admin.settings.light')}</span>
                  {theme === 'light' && <Check className="h-3 w-3 text-amber-600 dark:text-amber-400" />}
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border p-3 text-xs font-medium transition-all ${
                    theme === 'dark'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300 shadow-xs'
                      : 'border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0b0e14]/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161d2c]'
                  }`}
                >
                  <Moon className="h-4 w-4 text-sky-500" />
                  <span>{t('admin.settings.dark')}</span>
                  {theme === 'dark' && <Check className="h-3 w-3 text-amber-600 dark:text-amber-400" />}
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('system')}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border p-3 text-xs font-medium transition-all ${
                    theme === 'system'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300 shadow-xs'
                      : 'border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0b0e14]/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161d2c]'
                  }`}
                >
                  <Laptop className="h-4 w-4 text-slate-500" />
                  <span>{t('admin.settings.system')}</span>
                  {theme === 'system' && <Check className="h-3 w-3 text-amber-600 dark:text-amber-400" />}
                </button>
              </div>
            </div>

            {/* Layout Density Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('admin.settings.densityTitle')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLayoutDensity('comfortable')}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                    layoutDensity === 'comfortable'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300'
                      : 'border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0b0e14]/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161d2c]'
                  }`}
                >
                  <span>{t('admin.settings.densityComfortable')}</span>
                  {layoutDensity === 'comfortable' && <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />}
                </button>

                <button
                  type="button"
                  onClick={() => setLayoutDensity('compact')}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                    layoutDensity === 'compact'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300'
                      : 'border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0b0e14]/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161d2c]'
                  }`}
                >
                  <span>{t('admin.settings.densityCompact')}</span>
                  {layoutDensity === 'compact' && <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />}
                </button>
              </div>
            </div>

            {/* Content Container Width */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('admin.settings.widthTitle')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setContentWidth('contained')}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                    contentWidth === 'contained'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300'
                      : 'border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0b0e14]/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161d2c]'
                  }`}
                >
                  <span>{t('admin.settings.widthConstrained')}</span>
                  {contentWidth === 'contained' && <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />}
                </button>

                <button
                  type="button"
                  onClick={() => setContentWidth('full')}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                    contentWidth === 'full'
                      ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300'
                      : 'border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0b0e14]/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161d2c]'
                  }`}
                >
                  <span>{t('admin.settings.widthFull')}</span>
                  {contentWidth === 'full' && <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />}
                </button>
              </div>
            </div>

            {/* Sidebar Collapse Toggle */}
            <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-[#222d42] p-3">
              <div className="space-y-0.5">
                <div className="text-xs font-medium text-slate-900 dark:text-white">
                  {t('admin.settings.sidebarTitle')}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isSidebarCollapsed ? t('admin.settings.sidebarCollapsed') : t('admin.settings.sidebarExpanded')}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={toggleSidebarCollapse}
                className="flex items-center gap-1.5 border-slate-200 dark:border-[#222d42] bg-slate-100 dark:bg-[#1a2334] text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#253248]"
              >
                {isSidebarCollapsed ? (
                  <>
                    <PanelLeftOpen className="h-3.5 w-3.5 text-amber-500" />
                    {t('admin.settings.sidebarExpanded')}
                  </>
                ) : (
                  <>
                    <PanelLeftClose className="h-3.5 w-3.5 text-amber-500" />
                    {t('admin.settings.sidebarCollapsed')}
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Global Store Settings Card */}
        <Card className="border border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622]">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Settings className="h-4 w-4 text-amber-500 dark:text-amber-400" />
              <CardTitle className="text-slate-900 dark:text-white">
                {t('admin.settings.envCard')}
              </CardTitle>
            </div>
            <CardDescription className="text-slate-500 dark:text-slate-400">
              {t('admin.settings.envCardDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-[#222d42] bg-slate-50 dark:bg-[#0b0e14]/40 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {t('admin.settings.prismaEngine')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('admin.settings.prismaDetails')}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 dark:border-[#222d42] bg-slate-50 dark:bg-[#0b0e14]/40 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {t('admin.settings.edaEngine')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('admin.settings.edaDetails')}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 dark:border-[#222d42] bg-slate-50 dark:bg-[#0b0e14]/40 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {t('admin.settings.supabaseEngine')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('admin.settings.supabaseDetails')}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 dark:border-[#222d42] bg-slate-50 dark:bg-[#0b0e14]/40 space-y-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {t('admin.settings.pgbouncerEngine')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('admin.settings.pgbouncerDetails')}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
