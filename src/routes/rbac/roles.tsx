import { createFileRoute, Link } from '@tanstack/react-router'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { ShieldCheck, Plus, Key } from 'lucide-react'

export const Route = createFileRoute('/rbac/roles')({
  component: RolesManagementPage,
})

const starterRoles = [
  {
    id: 'r-1',
    name: 'SUPER_ADMIN',
    description: 'Unrestricted root operational and system access',
    users: 2,
    variant: 'rose' as const,
  },
  {
    id: 'r-2',
    name: 'STORE_MANAGER',
    description: 'Inventory adjustments, financial reports, and shift scheduling',
    users: 5,
    variant: 'amber' as const,
  },
  {
    id: 'r-3',
    name: 'CASHIER',
    description: 'POS register order creation, receipt prints, and table status',
    users: 12,
    variant: 'teal' as const,
  },
  {
    id: 'r-4',
    name: 'KITCHEN_STAFF',
    description: 'Kitchen Display System ticket view and status transitions',
    users: 8,
    variant: 'purple' as const,
  },
  {
    id: 'r-5',
    name: 'INVENTORY_CLERK',
    description: 'Stock receipt inbound logging, counts, and supplier catalog',
    users: 4,
    variant: 'blue' as const,
  },
]

function RolesManagementPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-amber-400 text-slate-950 font-bold">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Role-Based Access Control (RBAC)
            </h1>
            <p className="text-xs text-slate-400">
              Manage enterprise roles, permission assignments, and guard policies.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/rbac/permissions"
            className="flex items-center gap-1.5 rounded border border-[#222d42] bg-[#161d2c] px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1e2638]"
          >
            <Key className="h-3.5 w-3.5" />
            Permission Matrix
          </Link>
          <Button className="flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            New Role
          </Button>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Role Identifier</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="text-right">Assigned Users</TableHead>
            <TableHead className="w-[120px] text-center">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {starterRoles.map((role) => (
            <TableRow key={role.id}>
              <TableCell className="font-mono font-semibold">
                <AirtableBadge variant={role.variant} dot={true}>
                  {role.name}
                </AirtableBadge>
              </TableCell>
              <TableCell className="text-xs text-slate-300">
                {role.description}
              </TableCell>
              <TableCell className="text-right font-mono-numbers text-white font-bold">
                {role.users}
              </TableCell>
              <TableCell className="text-center">
                <AirtableBadge variant="emerald" dot={false}>
                  ACTIVE
                </AirtableBadge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
