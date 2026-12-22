import type { ProductStatus, ProductType } from '../types/products.types'

export type CsvLanguage = 'en' | 'ar'

export const BASE_CSV_COLUMN_KEYS = [
  'productCode',
  'name',
  'nameAr',
  'categoryCode',
  'categoryName',
  'brandCode',
  'brandName',
  'productType',
  'status',
  'primarySku',
  'baseUomCode',
  'hasVariants',
  'createdAt',
] as const

export const EXTENDED_CSV_COLUMN_KEYS = [
  'description',
  'primaryBarcode',
  'allBarcodes',
  'defaultTaxCode',
  'defaultTaxName',
  'defaultTaxRate',
  'storageCondition',
  'isFragile',
  'requiresRefrigeration',
  'minStorageTemp',
  'maxStorageTemp',
  'trackExpiration',
  'trackBatchLot',
  'trackSerialNumber',
  'imageUrl',
] as const

export const IMPORT_TEMPLATE_COLUMN_KEYS = [
  'productCode',
  'name',
  'nameAr',
  'categoryCode',
  'brandCode',
  'productType',
  'primarySku',
  'baseUomCode',
] as const

export type BaseCsvColumnKey = (typeof BASE_CSV_COLUMN_KEYS)[number]
export type ExtendedCsvColumnKey = (typeof EXTENDED_CSV_COLUMN_KEYS)[number]
export type CsvColumnKey = BaseCsvColumnKey | ExtendedCsvColumnKey

export const CSV_HEADER_TRANSLATIONS: Record<
  CsvColumnKey,
  { en: string; ar: string }
> = {
  productCode: { en: 'Product Code', ar: 'كود المنتج' },
  name: { en: 'Product Name (EN)', ar: 'اسم المنتج (إنجليزي)' },
  nameAr: { en: 'Product Name (AR)', ar: 'اسم المنتج (عربي)' },
  categoryCode: { en: 'Category Code', ar: 'كود التصنيف' },
  categoryName: { en: 'Category Name', ar: 'اسم التصنيف' },
  brandCode: { en: 'Brand Code', ar: 'كود العلامة التجارية' },
  brandName: { en: 'Brand Name', ar: 'اسم العلامة التجارية' },
  productType: { en: 'Product Type', ar: 'نوع المنتج' },
  status: { en: 'Status', ar: 'الحالة' },
  primarySku: { en: 'Primary SKU', ar: 'رمز SKU الأساسي' },
  baseUomCode: { en: 'Base UOM Code', ar: 'كود وحدة القياس الأساسية' },
  hasVariants: { en: 'Has Variants', ar: 'يحتوي على متغيرات' },
  createdAt: { en: 'Created At', ar: 'تاريخ الإنشاء' },
  description: { en: 'Description', ar: 'الوصف' },
  primaryBarcode: { en: 'Primary Barcode', ar: 'الباركود الأساسي' },
  allBarcodes: { en: 'All Barcodes', ar: 'جميع الباركودات' },
  defaultTaxCode: { en: 'Default Tax Code', ar: 'كود الضريبة الافتراضية' },
  defaultTaxName: { en: 'Default Tax Name', ar: 'اسم الضريبة الافتراضية' },
  defaultTaxRate: { en: 'Default Tax Rate', ar: 'نسبة الضريبة الافتراضية' },
  storageCondition: { en: 'Storage Condition', ar: 'ظروف التخزين' },
  isFragile: { en: 'Is Fragile', ar: 'قابل للكسر' },
  requiresRefrigeration: { en: 'Requires Refrigeration', ar: 'يتطلب تبريد' },
  minStorageTemp: {
    en: 'Min Storage Temp (°C)',
    ar: 'أدنى حرارة تخزين (°C)',
  },
  maxStorageTemp: {
    en: 'Max Storage Temp (°C)',
    ar: 'أقصى حرارة تخزين (°C)',
  },
  trackExpiration: { en: 'Track Expiration', ar: 'تتبع تاريخ الصلاحية' },
  trackBatchLot: { en: 'Track Batch / Lot', ar: 'تتبع الدفعات / التشغيلات' },
  trackSerialNumber: {
    en: 'Track Serial Number',
    ar: 'تتبع الرقم التسلسلي',
  },
  imageUrl: { en: 'Image URL', ar: 'رابط الصورة' },
}

export const CSV_PRODUCT_TYPE_TRANSLATIONS: Record<
  ProductType,
  { en: string; ar: string }
> = {
  STOCKABLE: { en: 'Stockable', ar: 'قابل للتخزين' },
  CONSUMABLE: { en: 'Consumable', ar: 'مستهلكات' },
  SERVICE: { en: 'Service', ar: 'خدمة' },
  DIGITAL: { en: 'Digital', ar: 'رقمي' },
  BUNDLE: { en: 'Bundle', ar: 'حزمة مجمعة' },
  KIT: { en: 'Kit', ar: 'طقم مجمع' },
}

export const CSV_PRODUCT_STATUS_TRANSLATIONS: Record<
  ProductStatus,
  { en: string; ar: string }
> = {
  DRAFT: { en: 'Draft', ar: 'مسودة' },
  PENDING_APPROVAL: { en: 'Pending Approval', ar: 'بانتظار الاعتماد' },
  ACTIVE: { en: 'Active', ar: 'نشط' },
  INACTIVE: { en: 'Inactive', ar: 'غير نشط' },
  ARCHIVED: { en: 'Archived', ar: 'مؤرشف' },
  REJECTED: { en: 'Rejected', ar: 'مرفوض' },
}

export const CSV_BOOLEAN_TRANSLATIONS = {
  true: { en: 'Yes', ar: 'نعم' },
  false: { en: 'No', ar: 'لا' },
} as const

function collapseWhitespace(value: string): string {
  return value.replace(/^\uFEFF/, '').trim().replace(/\s+/g, ' ')
}

function toLegacyCamelKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\s_-]+([a-z])/g, (_, c: string) => c.toUpperCase())
}

// Build reverse lookup map once from canonical keys, EN labels, and AR labels
const HEADER_ALIAS_MAP = new Map<string, string>()

for (const key of Object.keys(CSV_HEADER_TRANSLATIONS) as CsvColumnKey[]) {
  const canonical = key.toLowerCase()
  const labels = CSV_HEADER_TRANSLATIONS[key]
  HEADER_ALIAS_MAP.set(canonical, canonical)
  HEADER_ALIAS_MAP.set(collapseWhitespace(labels.en).toLowerCase(), canonical)
  HEADER_ALIAS_MAP.set(collapseWhitespace(labels.ar).toLowerCase(), canonical)
}

// Reverse lookup map for product types (EN/AR labels and enum keys)
const PRODUCT_TYPE_ALIAS_MAP = new Map<string, ProductType>()

for (const typeKey of Object.keys(
  CSV_PRODUCT_TYPE_TRANSLATIONS,
) as ProductType[]) {
  const labels = CSV_PRODUCT_TYPE_TRANSLATIONS[typeKey]
  PRODUCT_TYPE_ALIAS_MAP.set(typeKey.toLowerCase(), typeKey)
  PRODUCT_TYPE_ALIAS_MAP.set(
    collapseWhitespace(labels.en).toLowerCase(),
    typeKey,
  )
  PRODUCT_TYPE_ALIAS_MAP.set(
    collapseWhitespace(labels.ar).toLowerCase(),
    typeKey,
  )
}

/**
 * Normalize a CSV header label (Arabic, friendly English, or legacy camelCase/snake_case)
 * into the lowercase canonical key used by ImportExportService.validateImport().
 */
export function normalizeCsvHeaderKey(rawHeader: string): string {
  const cleaned = collapseWhitespace(rawHeader)
  const lowered = cleaned.toLowerCase()

  const directMatch = HEADER_ALIAS_MAP.get(lowered)
  if (directMatch) return directMatch

  const camelKey = toLegacyCamelKey(cleaned)
  const camelMatch = HEADER_ALIAS_MAP.get(camelKey.toLowerCase())
  if (camelMatch) return camelMatch

  return camelKey
}

/**
 * Normalize a CSV Product Type cell value (Arabic label, friendly English label, or enum code)
 * back to the canonical ProductType enum.
 */
export function normalizeCsvProductType(rawValue: string): ProductType {
  const cleaned = collapseWhitespace(rawValue)
  if (!cleaned) return 'STOCKABLE'
  const mapped = PRODUCT_TYPE_ALIAS_MAP.get(cleaned.toLowerCase())
  if (mapped) return mapped
  return cleaned.toUpperCase() as ProductType
}

export function formatCsvProductType(
  value: ProductType,
  language?: CsvLanguage,
): string {
  if (!language) return value
  return CSV_PRODUCT_TYPE_TRANSLATIONS[value]?.[language] ?? value
}

export function formatCsvProductStatus(
  value: ProductStatus,
  language?: CsvLanguage,
): string {
  if (!language) return value
  return CSV_PRODUCT_STATUS_TRANSLATIONS[value]?.[language] ?? value
}

export function formatCsvBoolean(
  value: boolean,
  language?: CsvLanguage,
): boolean | string {
  if (!language) return value
  return value
    ? CSV_BOOLEAN_TRANSLATIONS.true[language]
    : CSV_BOOLEAN_TRANSLATIONS.false[language]
}

/**
 * Get the ordered list of CSV column keys for catalog export.
 */
export function getCsvExportColumnKeys(
  includeExtendedFields: boolean,
): CsvColumnKey[] {
  return includeExtendedFields
    ? [...BASE_CSV_COLUMN_KEYS, ...EXTENDED_CSV_COLUMN_KEYS]
    : [...BASE_CSV_COLUMN_KEYS]
}

/**
 * Get the ordered list of CSV header strings for export.
 * When `language` is omitted, returns legacy camelCase column keys.
 */
export function getCsvHeaderLabels(
  includeExtendedFields: boolean,
  language?: CsvLanguage,
): string[] {
  const keys = getCsvExportColumnKeys(includeExtendedFields)
  if (!language) return keys
  return keys.map((key) => CSV_HEADER_TRANSLATIONS[key][language])
}

/**
 * Build a UTF-8 BOM CSV import template with English or Arabic headers and sample rows.
 */
export function buildCatalogImportTemplateCsv(language: CsvLanguage): string {
  const headers = IMPORT_TEMPLATE_COLUMN_KEYS.map(
    (key) => CSV_HEADER_TRANSLATIONS[key][language],
  )
  const stockableLabel = formatCsvProductType('STOCKABLE', language)

  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`
  const sampleRows = [
    [
      'PRD-SAMPLE-01',
      'Sample Organic Coffee',
      'قهوة عضوية عينة',
      'BEVERAGES',
      'ACME',
      stockableLabel,
      'SKU-COF-01',
      'PCS',
    ],
    [
      'PRD-SAMPLE-02',
      'Sample Dark Chocolate',
      'شوكولاتة داكنة عينة',
      'SNACKS',
      '',
      stockableLabel,
      'SKU-CHO-02',
      'PCS',
    ],
  ]

  const lines = [
    headers.map(escape).join(','),
    ...sampleRows.map((row) => row.map(escape).join(',')),
  ]

  return `\uFEFF${lines.join('\n')}`
}
