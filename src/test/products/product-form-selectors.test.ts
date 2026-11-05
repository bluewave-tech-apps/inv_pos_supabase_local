import { describe, it, expect } from 'vitest'
import { TaxService } from '@/modules/finance/services/tax.service'
import { UnitsService } from '@/modules/units/services/units.service'
import type { ComboboxOption } from '@/components/ui/combobox'

describe('Product Creation Selectors & Combobox Data Mapping', () => {
  it('should retrieve units of measure and map to combobox options with base unit indicators', async () => {
    const units = await UnitsService.listUnits()
    expect(Array.isArray(units)).toBe(true)
    expect(units.length).toBeGreaterThan(0)

    const uomOptions: ComboboxOption[] = units
      .filter((u) => u.isActive)
      .map((u) => ({
        value: u.id,
        label: `${u.name} (${u.symbol || u.code})`,
        subLabel: u.categoryName ? `${u.categoryName} • Code: ${u.code}` : `Code: ${u.code}`,
        badge: u.isBaseUnit ? 'Base Unit' : undefined,
        keywords: [u.name, u.code, u.symbol || '', u.categoryName || ''].filter(Boolean),
      }))

    expect(uomOptions.length).toBeGreaterThan(0)
    const baseUnit = uomOptions.find((opt) => opt.badge === 'Base Unit')
    expect(baseUnit).toBeDefined()
    expect(baseUnit?.value).toBeTruthy()
    expect(baseUnit?.label).toContain('(')
  })

  it('should retrieve taxes with effective rate and map to combobox options', async () => {
    const taxes = await TaxService.listTaxes()
    expect(Array.isArray(taxes)).toBe(true)

    const taxOptions: ComboboxOption[] = taxes
      .filter((t) => t.isActive)
      .map((t) => ({
        value: t.id,
        label: t.effectiveRate ? `${t.name} (${t.effectiveRate})` : t.name,
        subLabel: `${t.code}${t.jurisdictionName ? ` • ${t.jurisdictionName}` : ''}`,
        badge: t.effectiveRate || undefined,
        keywords: [t.name, t.code, t.effectiveRate || '', t.jurisdictionName || ''].filter(Boolean),
      }))

    expect(taxOptions.length).toBeGreaterThanOrEqual(1)
    const vatTax = taxOptions.find((t) => t.keywords?.includes('VAT_TEST_14'))
    expect(vatTax).toBeDefined()
    expect(vatTax?.badge).toBe('14.00%')
    expect(vatTax?.label).toContain('14.00%')
  })

  it('should correctly format category tree into hierarchical combobox options', () => {
    const mockCategoryTree = [
      {
        id: '1',
        name: 'Beverages',
        code: 'BEV',
        children: [
          {
            id: '2',
            name: 'Coffee',
            code: 'COF',
            children: [
              {
                id: '3',
                name: 'Whole Beans',
                code: 'WB',
                children: [],
              },
            ],
          },
        ],
      },
      {
        id: '4',
        name: 'Bakery',
        code: 'BAK',
        children: [],
      },
    ]

    const flattenCategories = (
      nodes: typeof mockCategoryTree,
      depth = 0,
      parentPath = ''
    ): ComboboxOption[] => {
      let list: ComboboxOption[] = []
      nodes.forEach((node) => {
        const currentPath = parentPath ? `${parentPath} > ${node.name}` : node.name
        list.push({
          value: node.id,
          label: `${'— '.repeat(depth)}${node.name}`,
          subLabel: depth > 0 ? currentPath : undefined,
          badge: node.code || undefined,
          keywords: [node.name, node.code || '', currentPath].filter(Boolean),
        })
        if (node.children && node.children.length > 0) {
          list = list.concat(flattenCategories(node.children, depth + 1, currentPath))
        }
      })
      return list
    }

    const options = flattenCategories(mockCategoryTree)
    expect(options).toHaveLength(4)

    // Root node
    expect(options[0].label).toBe('Beverages')
    expect(options[0].subLabel).toBeUndefined()
    expect(options[0].badge).toBe('BEV')

    // 1st level child
    expect(options[1].label).toBe('— Coffee')
    expect(options[1].subLabel).toBe('Beverages > Coffee')
    expect(options[1].keywords).toContain('Beverages > Coffee')

    // 2nd level child
    expect(options[2].label).toBe('— — Whole Beans')
    expect(options[2].subLabel).toBe('Beverages > Coffee > Whole Beans')
    expect(options[2].keywords).toContain('Beverages > Coffee > Whole Beans')

    // Sibling root node
    expect(options[3].label).toBe('Bakery')
    expect(options[3].subLabel).toBeUndefined()
  })
})

