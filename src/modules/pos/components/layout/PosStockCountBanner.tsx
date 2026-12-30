/**
 * Real-time POS Cashier Notification Banner for Active Stock Counts
 * Informs cashiers of active operational locks on their fulfilling warehouse.
 * Feature: 019-stock-count-management (T027)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ShieldAlert, AlertTriangle, Info, Lock } from 'lucide-react';
import type { ActivePosLockNotificationDTO } from '@/modules/stock-count/types/stock-count.types';

interface PosStockCountBannerProps {
  notifications: ActivePosLockNotificationDTO[];
  onDismiss?: (sessionId: string) => void;
  onRequestOverride?: (sessionId: string) => void;
}

export const PosStockCountBanner: React.FC<PosStockCountBannerProps> = ({
  notifications,
  onDismiss,
  onRequestOverride,
}) => {
  const { t } = useTranslation('pos');

  if (!notifications || notifications.length === 0) {
    return null;
  }

  return (
    <div className="w-full space-y-2 mb-3">
      {notifications.map((notif) => {
        const isHard = notif.lockMode === 'HARD_FREEZE';
        const isSoft = notif.lockMode === 'SOFT_LOCK';
        const lockModeLabel = t(`stockBanner.lockModes.${notif.lockMode}`, {
          defaultValue: notif.lockMode,
        });

        return (
          <div
            key={notif.sessionId}
            className={`flex flex-col sm:flex-row items-start sm:items-center justify-between p-3 rounded-lg border text-sm transition-all shadow-sm ${
              isHard
                ? 'bg-destructive/10 border-destructive/30 text-destructive-foreground'
                : isSoft
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-100'
                : 'bg-blue-500/10 border-blue-500/30 text-blue-900 dark:text-blue-100'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                {isHard ? (
                  <ShieldAlert className="w-5 h-5 text-destructive animate-pulse" />
                ) : isSoft ? (
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                ) : (
                  <Info className="w-5 h-5 text-blue-600" />
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-foreground">
                    {t('stockBanner.activeTitle', { warehouseName: notif.warehouseName })}
                  </span>
                  <Badge
                    variant={isHard ? 'destructive' : 'secondary'}
                    className="text-xs uppercase font-mono tracking-wider"
                  >
                    <Lock className="w-3 h-3 me-1" />
                    {lockModeLabel}
                  </Badge>
                  <span className="text-xs text-muted-foreground font-mono">
                    ({notif.sessionNumber})
                  </span>
                </div>

                <p className="text-xs text-muted-foreground mt-0.5">
                  {isHard
                    ? t('stockBanner.hardDesc')
                    : isSoft
                    ? t('stockBanner.softDesc')
                    : t('stockBanner.defaultDesc')}
                  {' '}
                  {t('stockBanner.cashOpsNote')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 mt-2 sm:mt-0 self-end sm:self-auto">
              {isSoft && onRequestOverride && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onRequestOverride(notif.sessionId)}
                  className="h-7 text-xs bg-background/80"
                >
                  {t('stockBanner.requestOverride')}
                </Button>
              )}
              {onDismiss && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onDismiss(notif.sessionId)}
                  className="h-7 px-2 text-xs text-muted-foreground"
                >
                  {t('stockBanner.dismiss')}
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
