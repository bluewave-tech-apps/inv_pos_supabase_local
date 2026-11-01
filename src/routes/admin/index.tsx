import { createFileRoute } from '@tanstack/react-router'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { DollarSign, ShoppingBag, Database, Radio, HardDrive, Cpu } from 'lucide-react'

export const Route = createFileRoute('/admin/')({
  component: AdminDashboardPage,
})

function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white">
            Admin Telemetry & Operations
          </h1>
          <p className="text-xs text-slate-400">
            System health, database connection pool, and background event outbox telemetry.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AirtableBadge variant="emerald" dot={true}>
            Local Postgres 6543
          </AirtableBadge>
          <AirtableBadge variant="amber" dot={true}>
            Prisma 7 Active
          </AirtableBadge>
        </div>
      </div>

      {/* Telemetry Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Gross Volume"
          value="$48,920.50"
          unit="USD"
          trend={{ value: 14.8, isPositive: true, period: 'yesterday' }}
          icon={<DollarSign className="h-4 w-4 text-emerald-400" />}
        />
        <MetricCard
          label="Orders Processed"
          value="1,284"
          unit="orders"
          trend={{ value: 8.2, isPositive: true, period: 'yesterday' }}
          icon={<ShoppingBag className="h-4 w-4 text-sky-400" />}
        />
        <MetricCard
          label="EDA Outbox Pending"
          value="0"
          unit="events"
          trend={{ value: 0, isPositive: true, period: 'realtime' }}
          icon={<Radio className="h-4 w-4 text-amber-400" />}
        />
        <MetricCard
          label="Pool Connections"
          value="3 / 10"
          unit="active"
          icon={<Database className="h-4 w-4 text-purple-400" />}
        />
      </div>

      {/* Operations Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Cpu className="h-4 w-4 text-amber-400" />
              Infrastructure & Runtime Nodes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#222d42] pb-2">
              <span className="text-slate-400">Supabase Local Gateway</span>
              <span className="text-emerald-400">http://localhost:8001</span>
            </div>
            <div className="flex items-center justify-between border-b border-[#222d42] pb-2">
              <span className="text-slate-400">PostgreSQL Pooler (PgBouncer)</span>
              <span className="text-slate-200">localhost:6543 / inventory</span>
            </div>
            <div className="flex items-center justify-between border-b border-[#222d42] pb-2">
              <span className="text-slate-400">Direct Session Migration Port</span>
              <span className="text-slate-200">localhost:5433 / inventory</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">TanStack Start Framework</span>
              <span className="text-amber-400">v1.112+ SSR Fullstack</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-sky-400" />
              Event Outbox Dispatcher
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-slate-300">
            <p>
              The Prisma Transactional Outbox pattern guarantees atomic consistency. All domain events (order placement, inventory depletion, shift booking) are written to <code className="text-amber-400">event_outbox</code> inside the same database transaction.
            </p>
            <div className="rounded border border-[#222d42] bg-[#0b0e14] p-3 font-mono text-[11px] text-slate-400">
              STATUS: LISTENING ON IN-PROCESS BUS &amp; SUPABASE REALTIME
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
