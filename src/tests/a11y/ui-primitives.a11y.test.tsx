// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import axe from 'axe-core'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (
      key: string,
      defaultOrOpts?: string | Record<string, unknown>,
      maybeOpts?: Record<string, unknown>,
    ) => {
      const opts =
        typeof defaultOrOpts === 'object' && defaultOrOpts !== null
          ? defaultOrOpts
          : maybeOpts ?? {}
      const raw =
        typeof defaultOrOpts === 'string'
          ? defaultOrOpts
          : typeof opts.defaultValue === 'string'
            ? opts.defaultValue
            : (key.split('.').pop() ?? key)
      return raw.replace(/\{\{(\w+)\}\}/g, (_, token) =>
        opts[token] !== undefined ? String(opts[token]) : `{{${token}}}`,
      )
    },
    i18n: { language: 'en', dir: () => 'ltr' },
  }),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...rest }: { children?: ReactNode; to?: string; [k: string]: unknown }) => (
    <a href={typeof to === 'string' ? to : '#'} {...rest}>
      {children}
    </a>
  ),
}))

vi.mock('@/lib/i18n/useLanguage', () => ({
  useLanguage: () => ({
    language: 'en',
    isRtl: false,
    changeLanguage: vi.fn(),
  }),
}))

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { StatusBadge } from '@/components/design-system/StatusBadge'
import { ViewSwitcher } from '@/components/design-system/ViewSwitcher'
import { MetricCard } from '@/components/design-system/MetricCard'
import { LookupDataTable } from '@/components/lookups/LookupDataTable'
import { DependentSelect } from '@/components/lookups/DependentSelect'
import { AuthMinimalBar } from '@/components/layout/AuthMinimalBar'

beforeAll(() => {
  if (typeof HTMLCanvasElement !== 'undefined') {
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext
  }
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    })
  }
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
  if (!globalThis.IntersectionObserver) {
    globalThis.IntersectionObserver = class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
      root = null
      rootMargin = ''
      thresholds = []
    } as unknown as typeof IntersectionObserver
  }
})

afterEach(() => {
  cleanup()
})

async function expectZeroAxeViolations(container: HTMLElement) {
  const results = await axe.run(container, {
    runOnly: {
      type: 'tag',
      values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
    },
  })
  expect(
    results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.html).join('; ')})`),
  ).toEqual([])
}

describe('UI Primitives — WCAG 2.2 AA & ARIA Contracts', () => {
  it('Button supports standard, loading aria-busy, and disabled states without axe violations', async () => {
    const { container } = render(
      <div>
        <Button>Save Changes</Button>
        <Button isLoading>Submitting</Button>
      </div>,
    )
    const loadingBtn = screen.getByRole('button', { name: /Submitting/i })
    expect(loadingBtn).toBeDisabled()
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true')
    await expectZeroAxeViolations(container)
  })

  it('Input, Textarea, Checkbox, Switch, and DependentSelect preserve label & ARIA contracts', async () => {
    const onCheckedChange = vi.fn()
    const { container } = render(
      <form>
        <Label htmlFor="sku-input">Product SKU</Label>
        <Input id="sku-input" defaultValue="SKU-100" aria-invalid={false} />

        <Label htmlFor="notes-area">Notes</Label>
        <Textarea id="notes-area" defaultValue="Warehouse handling note" />

        <div className="flex items-center gap-2">
          <Checkbox id="active-chk" defaultChecked />
          <Label htmlFor="active-chk">Active item</Label>
        </div>

        <div className="flex items-center gap-2">
          <Switch id="track-switch" checked={true} onCheckedChange={onCheckedChange} aria-label="Track batch" />
        </div>

        <DependentSelect
          id="city-select"
          label="City"
          options={[{ value: '1', label: 'Cairo', parentId: 'EG' }]}
          value="1"
          parentValue="EG"
          onChange={vi.fn()}
          error="City is required"
        />
      </form>,
    )

    const sw = screen.getByRole('switch', { name: 'Track batch' })
    expect(sw).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(sw)
    expect(onCheckedChange).toHaveBeenCalledWith(false)

    const depSelect = screen.getByLabelText('City')
    expect(depSelect).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('City is required')

    await expectZeroAxeViolations(container)
  })

  it('Select renders an accessible trigger and options', async () => {
    const { container } = render(
      <div>
        <Label htmlFor="wh-select">Warehouse</Label>
        <Select defaultValue="wh1">
          <SelectTrigger id="wh-select" aria-label="Warehouse">
            <SelectValue placeholder="Choose warehouse" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All Warehouses</SelectItem>
            <SelectItem value="wh1">Main Warehouse</SelectItem>
          </SelectContent>
        </Select>
      </div>,
    )
    expect(screen.getByRole('combobox', { name: 'Warehouse' })).toBeInTheDocument()
    await expectZeroAxeViolations(container)
  })

  it('Tabs and Table expose semantic roles and pass axe', async () => {
    const { container } = render(
      <div>
        <Tabs defaultValue="tab1">
          <TabsList>
            <TabsTrigger value="tab1">Overview</TabsTrigger>
            <TabsTrigger value="tab2">Balances</TabsTrigger>
          </TabsList>
          <TabsContent value="tab1">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Code</TableHead>
                  <TableHead scope="col">Name</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>INV-01</TableCell>
                  <TableCell>Widget A</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TabsContent>
          <TabsContent value="tab2">Balances content</TabsContent>
        </Tabs>
      </div>,
    )
    expect(screen.getByRole('region')).toBeInTheDocument()
    expect(screen.getByRole('tablist')).toBeInTheDocument()
    await expectZeroAxeViolations(container)
  })

  it('StatusBadge, ViewSwitcher, MetricCard, and AuthMinimalBar satisfy interactive ARIA & axe checks', async () => {
    const onStatusClick = vi.fn()
    const onViewChange = vi.fn()
    const { container } = render(
      <main>
        <AuthMinimalBar />
        <StatusBadge variant="emerald" onClick={onStatusClick}>
          Active
        </StatusBadge>
        <StatusBadge variant="amber">Pending</StatusBadge>
        <ViewSwitcher currentView="table" onViewChange={onViewChange} />
        <MetricCard
          label="Revenue"
          value="12,400"
          unit="EGP"
          trend={{ value: 4.5, isPositive: true, period: 'last month' }}
        />
      </main>,
    )

    const activeBadgeBtn = screen.getByRole('button', { name: 'Active' })
    fireEvent.click(activeBadgeBtn)
    expect(onStatusClick).toHaveBeenCalledTimes(1)

    const viewGroup = screen.getByRole('group')
    expect(viewGroup).toBeInTheDocument()
    const tableBtn = screen.getByRole('button', { name: /Grid \/ Table/i })
    expect(tableBtn).toHaveAttribute('aria-pressed', 'true')

    await expectZeroAxeViolations(container)
  })

  it('LookupDataTable passes axe and exposes aria-sort on sortable headers', async () => {
    const { container } = render(
      <LookupDataTable
        title="Currencies"
        description="System currency codes"
        columns={[
          { header: 'Code', accessorKey: 'code', sortable: true },
          { header: 'Name', accessorKey: 'name', sortable: true },
        ]}
        data={[
          { id: '1', code: 'EGP', name: 'Egyptian Pound', isActive: true },
          { id: '2', code: 'USD', name: 'US Dollar', isActive: true },
        ]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    )

    const sortBtn = screen.getByRole('button', { name: /Code/i })
    fireEvent.click(sortBtn)
    expect(sortBtn.closest('th')).toHaveAttribute('aria-sort', 'ascending')
    await expectZeroAxeViolations(container)
  })

  it('Dialog renders an accessible dialog role with title and description', async () => {
    const { baseElement } = render(
      <Dialog open={true} onOpenChange={vi.fn()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Record</DialogTitle>
            <DialogDescription>Update record fields below.</DialogDescription>
          </DialogHeader>
          <Button>Confirm</Button>
        </DialogContent>
      </Dialog>,
    )

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await expectZeroAxeViolations(baseElement)
  })

  it('AlertDialog renders an accessible alertdialog role with title and description', async () => {
    const { baseElement } = render(
      <AlertDialog open={true} onOpenChange={vi.fn()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Item</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    )

    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    await expectZeroAxeViolations(baseElement)
  })
})
