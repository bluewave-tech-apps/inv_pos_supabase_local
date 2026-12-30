import React from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { LayoutGrid, Table, Calendar, ListFilter } from 'lucide-react'

export type ViewMode = 'grid' | 'table' | 'calendar' | 'list'

interface ViewSwitcherProps {
  currentView: ViewMode
  onViewChange: (view: ViewMode) => void
  availableViews?: ViewMode[]
  className?: string
}

export const ViewSwitcher: React.FC<ViewSwitcherProps> = ({
  currentView,
  onViewChange,
  availableViews = ['table', 'grid', 'calendar', 'list'],
  className,
}) => {
  const { t } = useTranslation()

  const viewsConfig: Record<
    ViewMode,
    { label: string; icon: React.ReactNode }
  > = {
    table: {
      label: t('common.viewSwitcher.table', 'Grid / Table'),
      icon: <Table className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    grid: {
      label: t('common.viewSwitcher.grid', 'Cards / Kanban'),
      icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    calendar: {
      label: t('common.viewSwitcher.calendar', 'Calendar'),
      icon: <Calendar className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    list: {
      label: t('common.viewSwitcher.list', 'List View'),
      icon: <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  }

  return (
    <div
      role="group"
      aria-label={t('common.viewSwitcher.groupLabel', 'View mode')}
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-secondary/80 p-1 text-muted-foreground',
        className,
      )}
    >
      {availableViews.map((view) => {
        const item = viewsConfig[view]
        const isActive = currentView === view

        return (
          <button
            key={view}
            type="button"
            aria-pressed={isActive}
            onClick={() => onViewChange(view)}
            className={cn(
              'flex min-h-7 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100 cursor-pointer',
              isActive
                ? 'bg-card dark:bg-surface-elevated text-primary-text'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export default ViewSwitcher
