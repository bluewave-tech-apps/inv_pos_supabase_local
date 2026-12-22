import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  Layers,
  Package,
  RefreshCw,
  RotateCcw,
  Tag,
} from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { useBrands } from '../hooks/useBrands'
import {
  useExportCatalog,
  useExportProductCount,
} from '../hooks/useImportExport'
import { useCategoryTree } from '../hooks/useProductCategories'
import type {
  ExportCatalogFilter,
  ExportScopeMode,
} from '../schemas/import-export.schema'
import { flattenCategoryTree } from '../utils/category-tree'
import {
  type CsvLanguage,
  getCsvHeaderLabels,
} from '../utils/csv-headers'
import { CsvLanguageToggle } from './CsvLanguageToggle'
import {
  MultiSelectFilter,
  type MultiSelectOption,
} from './MultiSelectFilter'

export function ProductExportPanel() {
  const { t, i18n } = useTranslation()
  const isArabic = i18n.language?.startsWith('ar')

  const [mode, setMode] = useState<ExportScopeMode>('ALL')
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([])
  const [selectedBrandIds, setSelectedBrandIds] = useState<string[]>([])
  const [includeSubcategories, setIncludeSubcategories] = useState(true)
  const [includeUnbranded, setIncludeUnbranded] = useState(false)
  const [includeExtendedFields, setIncludeExtendedFields] = useState(false)
  const [headerLanguage, setHeaderLanguage] = useState<CsvLanguage>(() =>
    isArabic ? 'ar' : 'en',
  )
  const [exportSuccessMessage, setExportSuccessMessage] = useState<
    string | null
  >(null)
  const [exportErrorMessage, setExportErrorMessage] = useState<string | null>(
    null,
  )

  const { data: categoryTree = [], isLoading: isCategoriesLoading } =
    useCategoryTree()
  const { data: brands = [], isLoading: isBrandsLoading } = useBrands()
  const exportMutation = useExportCatalog()

  const categoryOptions = useMemo<MultiSelectOption[]>(() => {
    const flattened = flattenCategoryTree(categoryTree, ' › ', (node) =>
      isArabic && node.nameAr ? node.nameAr : node.name,
    )
    return flattened.map((cat) => ({
      value: cat.id,
      label: cat.pathLabel,
      subLabel: cat.code,
      count: includeSubcategories
        ? cat.totalCountWithChildren
        : cat.directCount,
      keywords: [cat.name, cat.nameAr ?? '', cat.code],
    }))
  }, [categoryTree, isArabic, includeSubcategories])

  const brandOptions = useMemo<MultiSelectOption[]>(() => {
    return brands.map((brand) => ({
      value: brand.id,
      label: isArabic && brand.nameAr ? brand.nameAr : brand.name,
      subLabel: brand.code,
      count: brand.productCount,
      keywords: [brand.name, brand.nameAr ?? '', brand.code],
    }))
  }, [brands, isArabic])

  const hasCategoryFilter = selectedCategoryIds.length > 0
  const hasBrandFilter = selectedBrandIds.length > 0 || includeUnbranded
  const isFilteredWithoutSelection =
    mode === 'FILTERED' && !hasCategoryFilter && !hasBrandFilter
  const hasAnyFilter = hasCategoryFilter || hasBrandFilter

  const countFilter = useMemo<ExportCatalogFilter>(
    () => ({
      format: 'csv',
      mode,
      categoryIds:
        mode === 'FILTERED' && selectedCategoryIds.length > 0
          ? selectedCategoryIds
          : undefined,
      brandIds:
        mode === 'FILTERED' && selectedBrandIds.length > 0
          ? selectedBrandIds
          : undefined,
      includeSubcategories,
      includeUnbranded: mode === 'FILTERED' ? includeUnbranded : false,
      includeExtendedFields,
    }),
    [
      mode,
      selectedCategoryIds,
      selectedBrandIds,
      includeSubcategories,
      includeUnbranded,
      includeExtendedFields,
    ],
  )

  const exportFilter = useMemo<ExportCatalogFilter>(
    () => ({
      ...countFilter,
      headerLanguage,
    }),
    [countFilter, headerLanguage],
  )

  const previewHeaders = useMemo(
    () => getCsvHeaderLabels(includeExtendedFields, headerLanguage),
    [includeExtendedFields, headerLanguage],
  )

  const countQuery = useExportProductCount(
    countFilter,
    !isFilteredWithoutSelection,
  )

  const matchingCount = countQuery.data?.rowCount ?? 0
  const resolvedCategoryCount = countQuery.data?.resolvedCategoryCount ?? 0

  const handleResetFilters = () => {
    setSelectedCategoryIds([])
    setSelectedBrandIds([])
    setIncludeUnbranded(false)
    setIncludeSubcategories(true)
    setExportSuccessMessage(null)
    setExportErrorMessage(null)
  }

  const handleModeChange = (nextMode: ExportScopeMode) => {
    setMode(nextMode)
    setExportSuccessMessage(null)
    setExportErrorMessage(null)
  }

  const handleExport = async () => {
    if (isFilteredWithoutSelection || matchingCount === 0) return

    setExportSuccessMessage(null)
    setExportErrorMessage(null)

    try {
      const res = await exportMutation.mutateAsync(exportFilter)

      const blob = new Blob([res.csvContent], {
        type: 'text/csv;charset=utf-8;',
      })
      const url = URL.createObjectURL(blob)
      try {
        const link = document.createElement('a')
        link.href = url
        link.setAttribute('download', res.fileName)
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
      } finally {
        URL.revokeObjectURL(url)
      }

      setExportSuccessMessage(
        t('products.importExportPage.exportSuccess', {
          count: res.rowCount,
          fileName: res.fileName,
        }),
      )
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t('products.importExportPage.exportError')
      setExportErrorMessage(message)
    }
  }

  const isExportDisabled =
    exportMutation.isPending ||
    isFilteredWithoutSelection ||
    (countQuery.isLoading && countQuery.data === undefined) ||
    matchingCount === 0

  return (
    <Card className="p-6 space-y-6">
      {/* Section Header */}
      <div>
        <h3 className="text-base font-bold flex items-center gap-2">
          <FileSpreadsheet className="h-5 w-5 text-primary" />
          {t('products.importExportPage.exportDataset')}
        </h3>
        <p className="text-xs text-muted-foreground mt-1">
          {t('products.importExportPage.exportDesc')}
        </p>
      </div>

      {/* Feedback Alerts */}
      {exportSuccessMessage && (
        <Alert className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <AlertDescription>{exportSuccessMessage}</AlertDescription>
        </Alert>
      )}

      {exportErrorMessage && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{exportErrorMessage}</AlertDescription>
        </Alert>
      )}

      {/* Scope Mode Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => handleModeChange('ALL')}
          className={cn(
            'flex items-start gap-3 rounded-lg border p-4 text-start transition-colors cursor-pointer',
            mode === 'ALL'
              ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
              : 'border-border bg-card hover:bg-muted/40',
          )}
        >
          <div
            className={cn(
              'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md',
              mode === 'ALL'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground',
            )}
          >
            <Package className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold">
              {t('products.importExportPage.modeAll')}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('products.importExportPage.modeAllDesc')}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleModeChange('FILTERED')}
          className={cn(
            'flex items-start gap-3 rounded-lg border p-4 text-start transition-colors cursor-pointer',
            mode === 'FILTERED'
              ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
              : 'border-border bg-card hover:bg-muted/40',
          )}
        >
          <div
            className={cn(
              'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md',
              mode === 'FILTERED'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground',
            )}
          >
            <Filter className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold">
              {t('products.importExportPage.modeFiltered')}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('products.importExportPage.modeFilteredDesc')}
            </p>
          </div>
        </button>
      </div>

      {/* Category & Brand Filters */}
      {mode === 'FILTERED' && (
        <div className="rounded-lg border bg-muted/20 p-4 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Categories Filter */}
            <div className="space-y-2">
              <Label
                htmlFor="export-categories-select"
                className="text-xs font-semibold flex items-center gap-1.5"
              >
                <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                {t('products.importExportPage.filterCategory')}
              </Label>
              <MultiSelectFilter
                id="export-categories-select"
                options={categoryOptions}
                selectedValues={selectedCategoryIds}
                onChange={setSelectedCategoryIds}
                placeholder={t('products.importExportPage.selectCategories')}
                searchPlaceholder={t(
                  'products.importExportPage.searchCategories',
                )}
                emptyMessage={t('products.importExportPage.noCategoriesFound')}
                selectAllLabel={t('products.importExportPage.selectAll')}
                clearLabel={t('products.importExportPage.clearSelection')}
                selectedCountLabel={(count) =>
                  t('products.importExportPage.selectedCategoriesCount', {
                    count,
                  })
                }
                overflowLabel={(count) =>
                  t('products.importExportPage.moreSelected', { count })
                }
                loading={isCategoriesLoading}
                loadingLabel={t('products.importExportPage.loadingOptions')}
              />
              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="include-subcategories-switch"
                    className="text-xs font-medium cursor-pointer"
                  >
                    {t('products.importExportPage.includeSubcategories')}
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    {t('products.importExportPage.includeSubcategoriesHint')}
                  </p>
                </div>
                <Switch
                  id="include-subcategories-switch"
                  checked={includeSubcategories}
                  onCheckedChange={setIncludeSubcategories}
                />
              </div>
            </div>

            {/* Brands Filter */}
            <div className="space-y-2">
              <Label
                htmlFor="export-brands-select"
                className="text-xs font-semibold flex items-center gap-1.5"
              >
                <Tag className="h-3.5 w-3.5 text-muted-foreground" />
                {t('products.importExportPage.filterBrand')}
              </Label>
              <MultiSelectFilter
                id="export-brands-select"
                options={brandOptions}
                selectedValues={selectedBrandIds}
                onChange={setSelectedBrandIds}
                placeholder={t('products.importExportPage.selectBrands')}
                searchPlaceholder={t('products.importExportPage.searchBrands')}
                emptyMessage={t('products.importExportPage.noBrandsFound')}
                selectAllLabel={t('products.importExportPage.selectAll')}
                clearLabel={t('products.importExportPage.clearSelection')}
                selectedCountLabel={(count) =>
                  t('products.importExportPage.selectedBrandsCount', { count })
                }
                overflowLabel={(count) =>
                  t('products.importExportPage.moreSelected', { count })
                }
                pinnedToggle={{
                  label: t('products.importExportPage.unbrandedOption'),
                  description: t('products.importExportPage.unbrandedDesc'),
                  checked: includeUnbranded,
                  onToggle: () => setIncludeUnbranded((prev) => !prev),
                }}
                loading={isBrandsLoading}
                loadingLabel={t('products.importExportPage.loadingOptions')}
              />
            </div>
          </div>

          {hasCategoryFilter && hasBrandFilter && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline" className="font-mono text-[10px]">
                AND
              </Badge>
              <span>{t('products.importExportPage.andFilterHint')}</span>
            </div>
          )}

          {isFilteredWithoutSelection && (
            <div className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{t('products.importExportPage.noFilterSelectedHint')}</span>
            </div>
          )}
        </div>
      )}

      {/* Export Options: Language & Columns */}
      <div className="rounded-lg border divide-y">
        {/* CSV Header & Value Language Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4">
          <div className="space-y-1">
            <Label
              htmlFor="export-csv-language-toggle"
              className="text-xs font-semibold"
            >
              {t('products.importExportPage.csvLanguageLabel')}
            </Label>
            <p className="text-[11px] text-muted-foreground">
              {t('products.importExportPage.csvLanguageHint')}
            </p>
          </div>
          <CsvLanguageToggle
            id="export-csv-language-toggle"
            value={headerLanguage}
            onChange={setHeaderLanguage}
          />
        </div>

        {/* Extended Columns Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Label
                htmlFor="include-extended-fields-switch"
                className="text-xs font-semibold cursor-pointer"
              >
                {t('products.importExportPage.includeExtendedFields')}
              </Label>
              <Badge variant="secondary" className="text-[10px] font-mono">
                {includeExtendedFields
                  ? t('products.importExportPage.columnsIncludedExtended')
                  : t('products.importExportPage.columnsIncludedBase')}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {t('products.importExportPage.includeExtendedFieldsHint')}
            </p>
          </div>
          <Switch
            id="include-extended-fields-switch"
            checked={includeExtendedFields}
            onCheckedChange={setIncludeExtendedFields}
          />
        </div>

        {/* Live Header Row Preview */}
        <div className="p-4 bg-muted/20 space-y-2">
          <div className="text-[11px] font-medium text-muted-foreground">
            {t('products.importExportPage.headerPreviewLabel', {
              count: previewHeaders.length,
            })}
          </div>
          <div
            dir={headerLanguage === 'ar' ? 'rtl' : 'ltr'}
            className="flex flex-wrap gap-1.5"
          >
            {previewHeaders.map((header) => (
              <Badge
                key={header}
                variant="outline"
                className="bg-background font-normal text-[11px] py-0.5 px-2"
              >
                {header}
              </Badge>
            ))}
          </div>
        </div>
      </div>

      {/* Summary & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t pt-5">
        <div className="flex items-center gap-2.5 text-sm">
          {isFilteredWithoutSelection ? (
            <span className="text-xs text-muted-foreground">
              {t('products.importExportPage.awaitingFilterSelection')}
            </span>
          ) : countQuery.isError ? (
            <span className="text-xs text-destructive flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4" />
              {t('products.importExportPage.countError')}
            </span>
          ) : countQuery.isFetching && !countQuery.data ? (
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              {t('products.importExportPage.countingProducts')}
            </span>
          ) : matchingCount === 0 ? (
            <span className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4" />
              {t('products.importExportPage.noMatchingProducts')}
            </span>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <Badge
                variant="outline"
                className="border-primary/30 bg-primary/5 text-primary font-mono text-xs px-2.5 py-0.5"
              >
                {matchingCount}
              </Badge>
              <span className="text-xs font-medium">
                {t('products.importExportPage.matchingProductsCount', {
                  count: matchingCount,
                })}
              </span>
              {mode === 'FILTERED' &&
                hasCategoryFilter &&
                includeSubcategories &&
                resolvedCategoryCount > selectedCategoryIds.length && (
                  <span className="text-[11px] text-muted-foreground">
                    {t('products.importExportPage.resolvedCategoriesNote', {
                      count: resolvedCategoryCount,
                    })}
                  </span>
                )}
              {countQuery.isFetching && (
                <RefreshCw className="h-3 w-3 animate-spin text-muted-foreground" />
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {mode === 'FILTERED' && hasAnyFilter && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
              className="gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t('products.importExportPage.resetFilters')}
            </Button>
          )}
          <Button
            type="button"
            onClick={handleExport}
            disabled={isExportDisabled}
            className="gap-2"
          >
            {exportMutation.isPending ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                {t('products.importExportPage.generating')}
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                {t('products.importExportPage.generateDownload')}
              </>
            )}
          </Button>
        </div>
      </div>
    </Card>
  )
}
