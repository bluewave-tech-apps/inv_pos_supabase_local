import { createFileRoute, Link } from '@tanstack/react-router'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { ArrowLeft, Key } from 'lucide-react'

export const Route = createFileRoute('/rbac/permissions')({
  component: PermissionsMatrixPage,
})

const starterPermissions = [
  { action: 'MANAGE', subject: 'ALL', desc: 'Full root access to entire application' },
  { action: 'CREATE', subject: 'ORDERS', desc: 'Place new POS orders and charge tickets' },
  { action: 'READ', subject: 'INVENTORY', desc: 'View stock levels and pricing' },
  { action: 'UPDATE', subject: 'INVENTORY', desc: 'Adjust stock counts and inbound shipments' },
  { action: 'UPDATE', subject: 'TABLES', desc: 'Change table occupancy and reservation state' },
  { action: 'READ', subject: 'REPORTS', desc: 'Access revenue and financial audit dashboards' },
  { action: 'CREATE', subject: 'EVENTS', desc: 'Schedule meetings and shift reservations in FullCalendar' },
]

function PermissionsMatrixPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/rbac/roles"
            className="flex h-7 w-7 items-center justify-center rounded border border-[#222d42] bg-[#111622] text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              System Permissions Matrix
            </h1>
            <p className="text-xs text-slate-400">
              Action and Subject granular authorization rules enforced by route guards.
            </p>
          </div>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Action</TableHead>
            <TableHead>Subject Resource</TableHead>
            <TableHead>Description</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {starterPermissions.map((perm, idx) => (
            <TableRow key={idx}>
              <TableCell>
                <AirtableBadge variant="amber" dot={false}>
                  {perm.action}
                </AirtableBadge>
              </TableCell>
              <TableCell className="font-mono text-xs text-slate-200">
                {perm.subject}
              </TableCell>
              <TableCell className="text-xs text-slate-400">
                {perm.desc}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
