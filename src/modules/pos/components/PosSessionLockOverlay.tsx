/**
 * POS Terminal Session Lock Overlay
 * Blocks all mouse, touch, keyboard, and barcode scanner interactions on POS checkout
 * and operational workspaces until the active terminal has an OPEN drawer session.
 */

import React, { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Clock,
  ExternalLink,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import { OpenSessionDialog } from './OpenSessionDialog';
import type { OpenTerminalSessionPayload } from '../hooks/usePosActiveTerminalSession';

export interface PosSessionLockOverlayProps {
  isLocked: boolean;
  isLoading?: boolean;
  terminal: {
    id: string;
    code: string;
    name: string;
    defaultWarehouseName?: string;
  } | null;
  terminals: Array<{ id: string; code: string; name: string }>;
  currencySymbol?: string;
  onOpenSession: (payload: OpenTerminalSessionPayload) => Promise<unknown>;
  isOpeningSession: boolean;
  openSessionError?: string | null;
  onResetOpenSessionError?: () => void;
  onRefresh?: () => void;
  children: React.ReactNode;
}

export function PosSessionLockOverlay({
  isLocked,
  isLoading = false,
  terminal,
  terminals,
  currencySymbol = '$',
  onOpenSession,
  isOpeningSession,
  openSessionError = null,
  onResetOpenSessionError,
  onRefresh,
  children,
}: PosSessionLockOverlayProps) {
  const { t } = useTranslation('pos');
  const { hasPermission } = useAuthorization();
  const [isOpenDialogOpen, setIsOpenDialogOpen] = useState(false);

  const canOpenSession =
    hasPermission('pos.session.open') || hasPermission('pos.sale.create');

  useEffect(() => {
    if (!isLocked) {
      setIsOpenDialogOpen(false);
    }
  }, [isLocked]);

  const shouldBlockSubtree = isLoading || isLocked;

  const handleOpenDialog = () => {
    onResetOpenSessionError?.();
    setIsOpenDialogOpen(true);
  };

  return (
    <div className="relative min-h-[420px]">
      <div
        inert={shouldBlockSubtree ? true : undefined}
        aria-hidden={shouldBlockSubtree ? true : undefined}
        className={
          shouldBlockSubtree
            ? 'pointer-events-none select-none opacity-35 transition-opacity'
            : undefined
        }
      >
        {children}
      </div>

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-background/75 rounded-lg"
        >
          <Card className="w-full max-w-sm shadow-(--shadow-md) border-border">
            <CardContent className="p-6 flex flex-col items-center text-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />
              <div className="text-sm font-medium">
                {t('cartOps.sessionLock.checkingTitle')}
              </div>
              <p className="text-xs text-muted-foreground">
                {t('cartOps.sessionLock.checkingDesc')}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {!isLoading && isLocked && (
        <div
          className="absolute inset-0 z-30 flex items-start sm:items-center justify-center p-4 sm:p-8 bg-background/80 backdrop-blur-xs rounded-lg"
          role="region"
          aria-label={t('cartOps.sessionLock.lockedAria')}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-lg"
          >
            <Card className="border-[var(--status-rose-border)] shadow-(--shadow-md) bg-card">
              <CardContent className="p-6 space-y-5 text-center">
                <div className="mx-auto w-12 h-12 rounded-full bg-destructive/15 border border-destructive/30 flex items-center justify-center">
                  <Lock className="w-6 h-6 text-destructive" />
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Badge variant="destructive" className="gap-1">
                      <Clock className="w-3 h-3" />
                      {terminal
                        ? t('cartOps.sessionLock.badgeNoOpenSession')
                        : t('cartOps.sessionLock.badgeNoActiveTerminal')}
                    </Badge>
                    {terminal && (
                      <Badge variant="outline" className="font-mono text-xs">
                        {terminal.code} — {terminal.name}
                      </Badge>
                    )}
                  </div>

                  <h2 className="text-lg font-bold tracking-tight">
                    {terminal
                      ? t('cartOps.sessionLock.titleSessionRequired')
                      : t('cartOps.sessionLock.titleNoTerminal')}
                  </h2>

                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    {terminal
                      ? t('cartOps.sessionLock.descSessionRequired')
                      : t('cartOps.sessionLock.descNoTerminal')}
                  </p>
                </div>

                {!terminal ? (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <Button asChild size="sm">
                      <Link to="/pos/admin/terminals">
                        <Settings className="w-4 h-4 me-1.5" />
                        {t('cartOps.sessionLock.configureTerminals')}
                      </Link>
                    </Button>
                    {onRefresh && (
                      <Button variant="outline" size="sm" onClick={onRefresh}>
                        <RefreshCw className="w-3.5 h-3.5 me-1.5" />
                        {t('cartOps.sessionLock.refreshStatus')}
                      </Button>
                    )}
                  </div>
                ) : canOpenSession ? (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <Button size="sm" onClick={handleOpenDialog} className="gap-1.5">
                      <Play className="w-4 h-4" />
                      {t('cartOps.sessionLock.openNewSession')}
                    </Button>
                    <Button variant="outline" size="sm" asChild className="gap-1.5">
                      <Link to="/pos/sessions">
                        <ExternalLink className="w-3.5 h-3.5" />
                        {t('cartOps.sessionLock.manageDrawerSessions')}
                      </Link>
                    </Button>
                    {onRefresh && (
                      <Button variant="ghost" size="sm" onClick={onRefresh} className="gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5" />
                        {t('cartOps.sessionLock.refreshStatus')}
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    <div
                      role="status"
                      className="p-3 rounded-md border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] text-xs flex items-start gap-2 text-start"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        {t('cartOps.sessionLock.noPermissionNotice')}
                      </span>
                    </div>
                    {onRefresh && (
                      <Button variant="outline" size="sm" onClick={onRefresh} className="gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5" />
                        {t('cartOps.sessionLock.refreshStatus')}
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>
      )}

      <OpenSessionDialog
        isOpen={isOpenDialogOpen}
        terminals={terminals}
        defaultTerminalId={terminal?.id ?? null}
        lockTerminalSelection={Boolean(terminal)}
        currencySymbol={currencySymbol}
        errorMessage={openSessionError}
        isSubmitting={isOpeningSession}
        onClose={() => setIsOpenDialogOpen(false)}
        onConfirmOpen={async (payload) => {
          await onOpenSession(payload);
          setIsOpenDialogOpen(false);
        }}
      />
    </div>
  );
}
