import { createFileRoute } from '@tanstack/react-router'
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
import { useUIStore, type ThemeMode, type LayoutDensity, type ContentWidth } from '@/stores/ui.store'

export const Route = createFileRoute('/admin/settings')({
  component: AdminSettingsPage,
})

function AdminSettingsPage() {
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
          System Configuration
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Global store preferences, display layout configurations, and operational modes.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Display & UI Layout Preferences Card */}
        <Card className="border border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622]">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-amber-500 dark:text-amber-400" />
                <CardTitle className="text-slate-900 dark:text-white">Display & Layout Preferences</CardTitle>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={resetLayoutConfig}
                className="h-7 text-xs text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 flex items-center gap-1"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Defaults
              </Button>
            </div>
            <CardDescription className="text-slate-500 dark:text-slate-400">
              Customize appearance, spacing density, and navigation state. Stored persistently via Zustand.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Theme Mode Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Theme Appearance (Active: {resolvedTheme.toUpperCase()})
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
                  <span>Light</span>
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
                  <span>Dark</span>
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
                  <span>System</span>
                  {theme === 'system' && <Check className="h-3 w-3 text-amber-600 dark:text-amber-400" />}
                </button>
              </div>
            </div>

            {/* Layout Density Selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Layout Density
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
                  <span>Comfortable (Default)</span>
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
                  <span>Compact</span>
                  {layoutDensity === 'compact' && <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />}
                </button>
              </div>
            </div>

            {/* Content Container Width */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Content Width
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
                  <span>Contained (Max 7XL)</span>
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
                  <span>Full Width</span>
                  {contentWidth === 'full' && <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />}
                </button>
              </div>
            </div>

            {/* Sidebar Collapse Toggle */}
            <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-[#222d42] p-3">
              <div className="space-y-0.5">
                <div className="text-xs font-medium text-slate-900 dark:text-white">Sidebar State</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isSidebarCollapsed ? 'Sidebar is currently collapsed' : 'Sidebar is currently expanded'}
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
                    Expand
                  </>
                ) : (
                  <>
                    <PanelLeftClose className="h-3.5 w-3.5 text-amber-500" />
                    Collapse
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
              <CardTitle className="text-slate-900 dark:text-white">Global Store Settings</CardTitle>
            </div>
            <CardDescription className="text-slate-500 dark:text-slate-400">
              Configure POS receipts, default taxation, and currency standards.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Primary Store Name
              </label>
              <Input defaultValue="Main Operations HQ" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Default Currency
                </label>
                <Input defaultValue="USD" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tax Rate (%)
                </label>
                <Input type="number" defaultValue="8.5" />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Receipt Header Note
              </label>
              <Input defaultValue="Thank you for dining with us! Local Supabase POS." />
            </div>

            <Button className="flex items-center gap-2">
              <Save className="h-3.5 w-3.5" />
              Save Configuration
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
