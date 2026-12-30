import type { ProductCategoryDto } from '../types/products.types'

export interface FlatCategoryOption {
  id: string
  code: string
  name: string
  nameAr?: string | null
  pathLabel: string
  depth: number
  directCount: number
  totalCountWithChildren: number
  hasChildren: boolean
}

function computeSubtreeProductCount(node: ProductCategoryDto): number {
  const direct = node.productCount ?? 0
  if (!node.children || node.children.length === 0) {
    return direct
  }
  return (
    direct +
    node.children.reduce((sum, child) => sum + computeSubtreeProductCount(child), 0)
  )
}

/**
 * Flatten a hierarchical ProductCategoryDto tree into ordered selectable options
 * with path labels and cumulative descendant product counts.
 */
export function flattenCategoryTree(
  nodes: ProductCategoryDto[],
  separator = ' › ',
  localizeName?: (node: ProductCategoryDto) => string,
): FlatCategoryOption[] {
  const result: FlatCategoryOption[] = []

  const visit = (list: ProductCategoryDto[], parentPath: string[], depth: number) => {
    for (const node of list) {
      const displayName = localizeName ? localizeName(node) : node.name
      const nextPath = [...parentPath, displayName]
      const children = node.children ?? []
      const hasChildren = children.length > 0
      const directCount = node.productCount ?? 0
      const totalCountWithChildren = computeSubtreeProductCount(node)

      result.push({
        id: node.id,
        code: node.code,
        name: node.name,
        nameAr: node.nameAr,
        pathLabel: nextPath.join(separator),
        depth,
        directCount,
        totalCountWithChildren,
        hasChildren,
      })

      if (hasChildren) {
        visit(children, nextPath, depth + 1)
      }
    }
  }

  visit(nodes, [], 0)
  return result
}
