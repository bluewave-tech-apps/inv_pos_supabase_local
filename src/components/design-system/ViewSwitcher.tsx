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
        'inline-flex items-center gap-1 rounded-md border border-[#222d42] bg-[#111622] p-1 text-slate-300',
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
              'flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-all',
              isActive
                ? 'bg-amber-400 text-slate-950 font-semibold shadow-sm'
                : 'text-slate-400 hover:bg-[#1e2638] hover:text-slate-200',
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
