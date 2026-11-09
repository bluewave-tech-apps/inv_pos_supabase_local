import { requireAuth } from '@/modules/rbac/utils/route-guards'
import { createFileRoute, Link } from '@tanstack/react-router'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Boxes,
  Store,
  CalendarDays,
  ShieldCheck,
  Settings,
  TrendingUp,
  Layers,
  ArrowRight,
  Radio,
  Clock,
  Sparkles,
  Database,
} from 'lucide-react'
import { motion } from 'framer-motion'

export const Route = createFileRoute('/')({
  component: DashboardPage,
})

const modulesList = [
  {
    title: 'Inventory Management',
    desc: 'Real-time multi-location stock tracking, SKU catalog, movements log, and supplier directory.',
    icon: <Boxes className="h-5 w-5 text-amber-400" />,
    href: '/inventory',
    badge: '324 SKUs',
    badgeVariant: 'purple' as const,
  },
  {
    title: 'Restaurant & POS',
    desc: 'Touch-optimized cashier terminal, floor plan table occupancy, and kitchen display tickets.',
    icon: <Store className="h-5 w-5 text-sky-400" />,
    href: '/restaurant/pos',
    badge: 'Realtime POS',
    badgeVariant: 'teal' as const,
  },
  {
    title: 'Events & FullCalendar',
    desc: 'Multi-view scheduling for employee shifts, dining reservations, meetings, and equipment service.',
    icon: <CalendarDays className="h-5 w-5 text-emerald-400" />,
    href: '/events',
    badge: 'FullCalendar v6',
    badgeVariant: 'emerald' as const,
  },
  {
    title: 'Role-Based Access Control',
    desc: 'Enterprise RBAC/ABAC governance, dynamic roles matrix, operational scoping, and permission overrides.',
    icon: <ShieldCheck className="h-5 w-5 text-amber-400" />,
    href: '/settings/security',
    badge: 'Security Suite',
    badgeVariant: 'amber' as const,
  },
  {
    title: 'Admin Telemetry',
    desc: 'Database connection pool metrics, background event outbox dispatcher, and system audit logs.',
    icon: <Settings className="h-5 w-5 text-slate-300" />,
    href: '/admin',
    badge: 'ClickHouse Grid',
    badgeVariant: 'amber' as const,
  },
]

const recentDomainEvents = [
  {
    id: 'evt-891',
    event: 'order.placed',
    aggregate: 'Order #ORD-849102',
    payload: '$21.75 charged &bull; Table #04',
    time: '2m ago',
    variant: 'teal' as const,
  },
  {
    id: 'evt-890',
    event: 'inventory.stock_deducted',
    aggregate: 'SKU: BEV-ESP-001',
    payload: 'Qty -2 &bull; Remaining: 245 units',
    time: '2m ago',
    variant: 'amber' as const,
  },
  {
    id: 'evt-889',
    event: 'calendar.event_scheduled',
    aggregate: 'Shift: Morning Cashier',
    payload: 'Assigned to Operator 02 &bull; 07:30 AM',
    time: '14m ago',
    variant: 'blue' as const,
  },
  {
    id: 'evt-888',
    event: 'restaurant.table_status_changed',
    aggregate: 'Table #02',
    payload: 'Status transitioned: AVAILABLE &rarr; OCCUPIED',
    time: '26m ago',
    variant: 'rose' as const,
  },
]

function DashboardPage() {
  return (
    <div className="space-y-6">
      {/* Top Banner / Hero */}
      <div className="rounded-lg border border-[#222d42] bg-gradient-to-r from-[#111622] via-[#141b2a] to-[#111622] p-5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-mono text-xs text-amber-400 uppercase tracking-widest">
                Local Supabase &bull; Port 8001
              </span>
              <span className="text-slate-600">|</span>
              <span className="font-mono text-xs text-slate-400">
                PostgreSQL Pooler &bull; Port 6543
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Inventory &amp; Point of Sale Platform
            </h1>
            <p className="text-xs text-slate-400 max-w-2xl">
              Engineered with TanStack Start, Prisma 7 pg adapter, in-process Event-Driven Architecture (EDA) with Transactional Outbox, and ClickHouse &amp; Airtable hybrid design tokens.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/purchasing/dashboard"
              className="rounded-md bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 transition-transform hover:bg-amber-300 active:scale-95 shadow-sm"
            >
              Purchasing Hub
            </Link>
          </div>
        </div>
      </div>

      {/* ClickHouse-style Telemetry Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Today's Revenue"
          value="$3,420.50"
          unit="USD"
          trend={{ value: 12.5, isPositive: true, period: 'yesterday' }}
          icon={<TrendingUp className="h-4 w-4 text-emerald-400" />}
        />
        <MetricCard
          label="Active Dining Tables"
          value="4 / 12"
          unit="occupied"
          icon={<Store className="h-4 w-4 text-sky-400" />}
        />
        <MetricCard
          label="Pending Outbox Events"
          value="0"
          unit="events"
          icon={<Radio className="h-4 w-4 text-amber-400" />}
        />
        <MetricCard
          label="Low Stock Alerts"
          value="2"
          unit="SKUs"
          trend={{ value: 1, isPositive: false, period: 'reorder needed' }}
          icon={<Boxes className="h-4 w-4 text-rose-400" />}
        />
      </div>

      {/* Module Navigation Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-wider uppercase text-slate-700 dark:text-slate-300">
            Platform Modules
          </h2>
          <span className="text-xs text-slate-500 font-mono">
            Clean Architecture &bull; Ready for Expansion
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {modulesList.map((mod, idx) => (
            <motion.div
              key={mod.title}
              whileHover={{ y: -2 }}
              transition={{ duration: 0.15 }}
            >
              <Link to={mod.href} className="block h-full">
                <Card className="h-full transition-colors hover:border-amber-400/50 hover:bg-slate-50/80 dark:hover:bg-[#151c2b]">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 dark:border-[#222d42] bg-slate-100 dark:bg-[#0b0e14]">
                        {mod.icon}
                      </div>
                      <CardTitle className="text-sm font-bold text-slate-900 dark:text-white">
                        {mod.title}
                      </CardTitle>
                    </div>
                    <AirtableBadge variant={mod.badgeVariant} dot={false}>
                      {mod.badge}
                    </AirtableBadge>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-2">
                    <CardDescription className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {mod.desc}
                    </CardDescription>
                    <div className="flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 group">
                      <span>Open Module</span>
                      <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Event-Driven Architecture (EDA) Live Stream Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-200 dark:border-[#222d42]">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-purple-500 dark:text-purple-400" />
            <div>
              <CardTitle className="text-sm font-bold text-slate-900 dark:text-white">
                Event-Driven Architecture (EDA) &bull; Transactional Outbox Stream
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                Prisma Transactional Outbox atomically commits events, broadcasting via in-process bus and Supabase Realtime.
              </CardDescription>
            </div>
          </div>
          <AirtableBadge variant="emerald" dot={true}>
            Realtime Subscribed
          </AirtableBadge>
        </CardHeader>
        <CardContent className="pt-3">
          <div className="space-y-2">
            {recentDomainEvents.map((evt) => (
              <div
                key={evt.id}
                className="flex items-center justify-between rounded border border-slate-200 dark:border-[#222d42]/60 bg-slate-50/70 dark:bg-[#0b0e14] p-2.5 text-xs"
              >
                <div className="flex items-center gap-3">
                  <AirtableBadge variant={evt.variant} dot={true}>
                    {evt.event}
                  </AirtableBadge>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {evt.aggregate}
                  </span>
                  <span
                    className="text-slate-600 dark:text-slate-400"
                    dangerouslySetInnerHTML={{ __html: evt.payload }}
                  />
                </div>
                <div className="flex items-center gap-1 font-mono text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" />
                  {evt.time}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
