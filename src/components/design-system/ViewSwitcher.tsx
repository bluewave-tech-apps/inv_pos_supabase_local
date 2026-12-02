import React from 'react'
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
  const viewsConfig: Record<
    ViewMode,
    { label: string; icon: React.ReactNode }
  > = {
    table: { label: 'Grid / Table', icon: <Table className="h-3.5 w-3.5" /> },
    grid: { label: 'Cards / Kanban', icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    calendar: { label: 'Calendar', icon: <Calendar className="h-3.5 w-3.5" /> },
    list: { label: 'List View', icon: <ListFilter className="h-3.5 w-3.5" /> },
  }

  return (
    <div
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-border bg-secondary/80 p-1 text-muted-foreground',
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
            onClick={() => onViewChange(view)}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all duration-150 active:scale-[0.96] cursor-pointer',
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
