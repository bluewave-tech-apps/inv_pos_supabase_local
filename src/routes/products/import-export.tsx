import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Download, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { BulkImportWizard } from '@/modules/products/components/BulkImportWizard'
import { ProductExportPanel } from '@/modules/products/components/ProductExportPanel'

const ImportExportSearchSchema = z.object({
  tab: z.enum(['import', 'export']).optional(),
})

export const Route = createFileRoute('/products/import-export')({
  validateSearch: (search: Record<string, unknown>) =>
    ImportExportSearchSchema.parse(search),
  component: ImportExportPage,
})

function ImportExportPage() {
  const { t } = useTranslation()
  const { tab } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const activeTab: 'IMPORT' | 'EXPORT' = tab === 'export' ? 'EXPORT' : 'IMPORT'

  const handleTabChange = (nextTab: 'import' | 'export') => {
    navigate({
      search: { tab: nextTab },
      replace: true,
    })
  }

  return (
    <div className="space-y-6 p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-6">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm" className="h-9 w-9 p-0">
            <Link to="/products">
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {t('products.importExportPage.title')}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('products.importExportPage.subtitle')}
            </p>
          </div>
        </div>

        {/* Tab Toggle */}
        <div className="flex items-center rounded-lg border bg-muted p-1">
          <button
            type="button"
            onClick={() => handleTabChange('import')}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'IMPORT'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            {t('products.importExportPage.bulkImport')}
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('export')}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'EXPORT'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            {t('products.importExportPage.catalogExport')}
          </button>
        </div>
      </div>

      {/* Content based on Active Tab */}
      {activeTab === 'IMPORT' ? <BulkImportWizard /> : <ProductExportPanel />}
    </div>
  )
}
