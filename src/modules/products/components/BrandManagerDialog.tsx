import React, { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Edit2, Trash2, Globe, Search, Tag, Building2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  useBrands,
  useCreateBrand,
  useUpdateBrand,
  useDeleteBrand,
} from '../hooks/useBrands'
import { listCompaniesServerFn } from '@/modules/organization/api/organization.server'
import type { BrandDto } from '../types/products.types'

interface BrandFormData {
  id?: string
  code: string
  name: string
  nameAr?: string
  description?: string
  logoUrl?: string
  website?: string
  isActive: boolean
}

const initialForm: BrandFormData = {
  code: '',
  name: '',
  nameAr: '',
  description: '',
  logoUrl: '',
  website: '',
  isActive: true,
}

export function BrandManagerDialog() {
  const { t } = useTranslation()
  const [companies, setCompanies] = useState<Array<{ id: string | number; legalName: string; code: string }>>([])
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('')

  useEffect(() => {
    let isMounted = true
    listCompaniesServerFn()
      .then((comps) => {
        if (!isMounted) return
        setCompanies(comps)
        if (comps.length > 0 && !selectedCompanyId) {
          const preferred = comps.find((c) => c.code === 'COMPANY-ENTERPRISE') || comps[0]
          setSelectedCompanyId(String(preferred.id))
        }
      })
      .catch((err) => {
        console.error('Failed to load companies for brands:', err)
      })
    return () => {
      isMounted = false
    }
  }, [])

  const { data: brands = [], isLoading } = useBrands(true, selectedCompanyId || undefined)
  const createMutation = useCreateBrand(selectedCompanyId || undefined)
  const updateMutation = useUpdateBrand(selectedCompanyId || undefined)
  const deleteMutation = useDeleteBrand(selectedCompanyId || undefined)

  const [searchTerm, setSearchTerm] = useState('')
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [formData, setFormData] = useState<BrandFormData>(initialForm)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleOpenCreate = () => {
    setFormData(initialForm)
    setErrorMessage(null)
    setIsDialogOpen(true)
  }

  const handleOpenEdit = (brand: BrandDto) => {
    setFormData({
      id: brand.id,
      code: brand.code,
      name: brand.name,
      nameAr: brand.nameAr || '',
      description: brand.description || '',
      logoUrl: brand.logoUrl || '',
      website: brand.website || '',
      isActive: brand.isActive,
    })
    setErrorMessage(null)
    setIsDialogOpen(true)
  }

  const handleDelete = async (brand: BrandDto) => {
    if (confirm(t('products.brandsManager.confirmDelete', { name: brand.name }))) {
      try {
        await deleteMutation.mutateAsync(brand.id)
      } catch (err: any) {
        alert(err.message || t('products.brandsManager.errDelete'))
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    try {
      if (formData.id) {
        await updateMutation.mutateAsync({
          id: formData.id,
          code: formData.code,
          name: formData.name,
          nameAr: formData.nameAr || undefined,
          description: formData.description || undefined,
          logoUrl: formData.logoUrl || undefined,
          website: formData.website || undefined,
          isActive: formData.isActive,
        })
      } else {
        await createMutation.mutateAsync({
          code: formData.code,
          name: formData.name,
          nameAr: formData.nameAr || undefined,
          description: formData.description || undefined,
          logoUrl: formData.logoUrl || undefined,
          website: formData.website || undefined,
          isActive: formData.isActive,
        })
      }
      setIsDialogOpen(false)
    } catch (err: any) {
      setErrorMessage(err.message || t('products.brandsManager.errSave'))
    }
  }

  const filteredBrands = brands.filter(
    (b) =>
      b.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (b.nameAr && b.nameAr.includes(searchTerm))
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-1 min-w-[280px]">
          {/* Company Switcher */}
          {companies.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-md border border-border bg-white px-2.5 py-1.5 text-xs shadow-xs shrink-0">
              <Building2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <span className="text-muted-foreground font-medium">{t('products.common.companyLabel')}</span>
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer max-w-[220px] truncate"
              >
                {companies.map((c) => (
                  <option key={c.id} value={String(c.id)} className="">
                    {c.legalName} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('products.brandsManager.searchPlaceholder')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="ps-9"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground font-mono">
            {t(
              filteredBrands.length === 1
                ? 'products.brandsManager.countOne'
                : 'products.brandsManager.countOther',
              { count: filteredBrands.length }
            )}
          </span>
          <Button onClick={handleOpenCreate} className="gap-2">
            <Plus className="h-4 w-4" />
            {t('products.brandsManager.newBrandBtn')}
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">{t('products.brandsManager.loading')}</div>
        ) : filteredBrands.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground space-y-2">
            <Tag className="h-8 w-8 mx-auto opacity-40" />
            <p>{t('products.brandsManager.empty')}</p>
            <Button variant="outline" size="sm" onClick={handleOpenCreate}>
              {t('products.brandsManager.registerFirst')}
            </Button>
          </div>
        ) : (
          <table className="w-full text-sm text-start">
            <thead className="bg-muted/50 text-muted-foreground font-medium text-xs border-b">
              <tr>
                <th className="py-3 px-4">{t('products.brandsManager.colBrand')}</th>
                <th className="py-3 px-4">{t('products.brandsManager.colCode')}</th>
                <th className="py-3 px-4">{t('products.brandsManager.colWebsite')}</th>
                <th className="py-3 px-4">{t('products.brandsManager.colProducts')}</th>
                <th className="py-3 px-4">{t('products.brandsManager.colStatus')}</th>
                <th className="py-3 px-4 text-end">{t('products.brandsManager.colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredBrands.map((brand) => (
                <tr key={brand.id} className="hover:bg-accent/40 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-medium text-foreground">{brand.name}</div>
                    {brand.nameAr && (
                      <div className="text-xs text-muted-foreground font-arabic">{brand.nameAr}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">{brand.code}</td>
                  <td className="py-3 px-4">
                    {brand.website ? (
                      <a
                        href={brand.website}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary text-xs inline-flex items-center gap-1 hover:underline"
                      >
                        <Globe className="h-3 w-3" />
                        {t('products.brandsManager.websiteLink')}
                      </a>
                    ) : (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs">{brand.productCount || 0}</td>
                  <td className="py-3 px-4">
                    {brand.isActive ? (
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                        {t('products.common.active')}
                      </span>
                    ) : (
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20">
                        {t('products.common.inactive')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-end">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEdit(brand)}
                        className="h-8 w-8 p-0"
                      >
                        <Edit2 className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(brand)}
                        className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Brand Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {formData.id
                ? t('products.brandsManager.editDialogTitle')
                : t('products.brandsManager.createDialogTitle')}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div className="p-3 text-sm rounded bg-destructive/10 border border-destructive/20 text-destructive font-medium">
                {errorMessage}
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('products.brandsManager.brandCodeRequired')}
              </label>
              <Input
                required
                placeholder={t('products.brandsManager.brandCodePlaceholder')}
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  {t('products.brandsManager.nameEnRequired')}
                </label>
                <Input
                  required
                  placeholder={t('products.brandsManager.nameEnPlaceholder')}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  {t('products.brandsManager.nameArLabel')}
                </label>
                <Input
                  dir="rtl"
                  placeholder={t('products.brandsManager.nameArPlaceholder')}
                  value={formData.nameAr}
                  onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('products.brandsManager.websiteUrlLabel')}
              </label>
              <Input
                placeholder={t('products.brandsManager.websiteUrlPlaceholder')}
                value={formData.website}
                onChange={(e) => setFormData({ ...formData, website: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('products.brandsManager.logoUrlLabel')}
              </label>
              <Input
                placeholder={t('products.brandsManager.logoUrlPlaceholder')}
                value={formData.logoUrl}
                onChange={(e) => setFormData({ ...formData, logoUrl: e.target.value })}
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="brandActiveCheck"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-primary"
              />
              <label htmlFor="brandActiveCheck" className="text-sm font-medium">
                {t('products.brandsManager.activeInCatalog')}
              </label>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                {t('products.common.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {formData.id
                  ? t('products.common.saveChanges')
                  : t('products.brandsManager.registerBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
