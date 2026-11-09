import React from "react";
import { Outlet } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Radio, Database, Layers } from "lucide-react";
import { AppSidebar } from "./AppSidebar";
import { AppNavbar } from "./AppNavbar";
import { CommandSearchDialog } from "./CommandSearchDialog";
import { FirstLoginPasswordDialog } from "@/modules/employees/components/FirstLoginPasswordDialog";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { useUIStore } from "@/stores/ui.store";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { cn } from "@/lib/utils";

export function AppLayout() {
  const { t } = useTranslation();
  const { isRtl } = useLanguage();
  const { isAuthenticated } = useAuth();

  const {
    isSidebarCollapsed,
    isMobileSidebarOpen,
    isCommandSearchOpen,
    layoutDensity,
    contentWidth,
    toggleSidebarCollapse,
    setMobileSidebarOpen,
    toggleMobileSidebar,
    setCommandSearchOpen,
  } = useUIStore();

  return (
    <div className="flex min-h-screen w-full bg-slate-50 text-slate-900 dark:bg-[#0b0e14] dark:text-slate-100 font-sans antialiased selection:bg-amber-400 selection:text-slate-950 transition-colors duration-200">
      {/* Collapsible Sidebar - Only displayed when user is authenticated */}
      {isAuthenticated && (
        <AppSidebar
          isCollapsed={isSidebarCollapsed}
          isMobileOpen={isMobileSidebarOpen}
          onToggleCollapse={toggleSidebarCollapse}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Navbar */}
        <AppNavbar
          isSidebarCollapsed={isSidebarCollapsed}
          isMobileSidebarOpen={isMobileSidebarOpen}
          onToggleSidebarCollapse={toggleSidebarCollapse}
          onToggleMobileSidebar={toggleMobileSidebar}
          onOpenCommandSearch={() => setCommandSearchOpen(true)}
        />

        {/* Global Command Palette Search Dialog */}
        <CommandSearchDialog
          open={isCommandSearchOpen}
          onOpenChange={setCommandSearchOpen}
        />

        {/* Mandatory First-Login Password Change Guard */}
        {isAuthenticated && <FirstLoginPasswordDialog />}

        {/* Telemetry Status Strip */}
        <div className="border-b border-slate-200 dark:border-[#1e2638] bg-white/90 dark:bg-[#0b0e14]/90 px-4 py-1 text-[11px] text-slate-500 dark:text-slate-400 transition-colors">
          <div className="mx-auto flex w-full items-center justify-between">
            <div className="flex items-center gap-3 sm:gap-4 font-mono text-[10px] sm:text-[11px]">
              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400/90 font-semibold">
                <Radio className="h-3 w-3 animate-pulse text-emerald-500 dark:text-emerald-400" />
                <span className="hidden sm:inline">
                  {t("app.localRuntime")}
                </span>
                <span className="sm:hidden">RUNTIME</span>
              </span>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <span className="flex items-center gap-1 text-slate-600 dark:text-slate-400">
                <Database className="h-3 w-3 text-sky-500 dark:text-sky-400" />
                <span className="hidden sm:inline">{t("app.prisma7")}</span>
                <span className="sm:hidden">PRISMA</span>
              </span>
              <span className="hidden md:inline-block text-slate-300 dark:text-slate-600">
                |
              </span>
              <span className="hidden md:flex items-center gap-1 text-slate-600 dark:text-slate-400">
                <Layers className="h-3 w-3 text-purple-500 dark:text-purple-400" />
                <span>{t("app.eventOutbox")}</span>
              </span>
            </div>
            <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              UTC {new Date().toISOString().substring(11, 19)}
            </div>
          </div>
        </div>

        {/* Main Routed Page Content with Framer Motion transitions */}
        <main className="flex-1 overflow-x-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className={cn(
                "w-full transition-all duration-200",
                contentWidth === "full"
                  ? "max-w-none w-full px-3 sm:px-6"
                  : "mx-auto max-w-7xl px-4 sm:px-6",
                layoutDensity === "compact" ? "py-3 sm:py-4" : "py-6",
              )}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#0f1420] py-3 text-center text-xs text-slate-500 dark:text-slate-400 transition-colors">
          <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-2 px-4 sm:px-6">
            <div>Bluewave Tech Apps &bull;</div>
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              All rights reserved
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
