import React from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Bell, CheckCheck } from 'lucide-react'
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
import { useLanguage } from '@/lib/i18n/useLanguage'
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '../api/useNotifications'

export function NotificationBell({ enabled = true }: { enabled?: boolean }) {
  const { t } = useTranslation('refunds')
  const { language } = useLanguage()
  const navigate = useNavigate()
  const { data } = useNotifications(enabled)
  const markRead = useMarkNotificationRead()
  const markAllRead = useMarkAllNotificationsRead()

  const items = data?.items ?? []
  const unreadCount = data?.unreadCount ?? 0

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-muted-foreground hover:text-primary-text dark:hover:text-primary-text hover:bg-secondary/70"
          aria-label={t('notifications.title', 'Notifications')}
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-80 max-h-96 overflow-y-auto border-border bg-card"
      >
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="p-0 text-xs font-semibold">
            {t('notifications.title', 'Notifications')}
          </DropdownMenuLabel>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[11px]"
              onClick={() => markAllRead.mutate()}
            >
              <CheckCheck className="h-3 w-3 me-1" />
              {t('notifications.markAllRead', 'Mark all read')}
            </Button>
          )}
        </div>
        <DropdownMenuSeparator />
        {items.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-muted-foreground">
            {t('notifications.empty', 'No notifications')}
          </div>
        ) : (
          items.map((item) => {
            const title = language === 'ar' ? item.titleAr : item.titleEn
            const body = language === 'ar' ? item.bodyAr : item.bodyEn
            return (
              <DropdownMenuItem
                key={item.id}
                onClick={() => {
                  if (!item.isRead) {
                    markRead.mutate(item.id)
                  }
                  if (item.actionUrl) {
                    void navigate({ to: item.actionUrl })
                  }
                }}
                className="flex flex-col items-start gap-1 py-2.5 cursor-pointer"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground truncate">
                    {title}
                  </span>
                  {!item.isRead && (
                    <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground line-clamp-2">
                  {body}
                </p>
              </DropdownMenuItem>
            )
          })
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
