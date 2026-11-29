import { describe, it, expect, beforeEach } from 'vitest'
import i18n from '@/lib/i18n'

describe('Comprehensive Modules Translation & Localization Test', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('should verify all 28 module namespaces exist in i18n resources', () => {
    const modules = [
      'admin',
      'auth',
      'customers',
      'documents',
      'employees',
      'finance',
      'fulfillment',
      'inventory',
      'organization',
      'payments',
      'pos',
      'pricing',
      'products',
      'promotions',
      'purchasing',
      'rbac',
      'refunds',
      'returns',
      'sales',
      'salesChannels',
      'stockBalance',
      'stockCount',
      'stores',
      'suppliers',
      'transactions',
      'transfers',
      'units',
      'warehouse',
    ]

    for (const mod of modules) {
      const enBundle = i18n.getResourceBundle('en', mod)
      const arBundle = i18n.getResourceBundle('ar', mod)
      expect(enBundle, `Module ${mod} must have EN resource bundle`).toBeDefined()
      expect(arBundle, `Module ${mod} must have AR resource bundle`).toBeDefined()
    }
  })

  it('should verify leaf key symmetry between EN and AR for every module', () => {
    function getLeafKeys(obj: Record<string, any>, prefix = ''): string[] {
      const keys: string[] = []
      for (const [key, value] of Object.entries(obj)) {
        const fullKey = prefix ? `${prefix}.${key}` : key
        if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
          keys.push(...getLeafKeys(value, fullKey))
        } else {
          keys.push(fullKey)
        }
      }
      return keys
    }

    const modules = [
      'admin',
      'auth',
      'customers',
      'documents',
      'employees',
      'finance',
      'fulfillment',
      'inventory',
      'organization',
      'payments',
      'pos',
      'pricing',
      'products',
      'promotions',
      'purchasing',
      'rbac',
      'refunds',
      'returns',
      'sales',
      'salesChannels',
      'stockBalance',
      'stockCount',
      'stores',
      'suppliers',
      'transactions',
      'transfers',
      'units',
      'warehouse',
    ]

    for (const mod of modules) {
      const enBundle = i18n.getResourceBundle('en', mod) || {}
      const arBundle = i18n.getResourceBundle('ar', mod) || {}

      const enKeys = getLeafKeys(enBundle).sort()
      const arKeys = getLeafKeys(arBundle).sort()

      const missingInAr = enKeys.filter((k) => !arKeys.includes(k))
      const missingInEn = arKeys.filter((k) => !enKeys.includes(k))

      expect(missingInAr, `Module ${mod} has keys missing in AR`).toEqual([])
      expect(missingInEn, `Module ${mod} has keys missing in EN`).toEqual([])
      expect(enKeys.length, `Module ${mod} must have translation keys`).toBeGreaterThan(0)
    }
  })

  it('should return accurate English and Arabic translations for core business concepts', async () => {
    // English assertions
    await i18n.changeLanguage('en')
    expect(i18n.t('auth:firstLogin.title')).toBe('Set Permanent Password')
    expect(i18n.t('documents:templates.configTitle')).toBe('Configure Document Print Template')
    expect(i18n.t('organization:warehouseRouting.storeOutlet')).toBe('Store Outlet')
    expect(i18n.t('payments:aging.daysOver90')).toBe('>90 Days (Delinquent)')
    expect(i18n.t('pricing:precedenceTiers.tier1')).toContain('1. Customer Contract Specific')
    expect(i18n.t('promotions:campaigns.newCampaign')).toBe('Create Coupon Campaign')
    expect(i18n.t('purchasing:inspection.modalTitle')).toBe('Dock Receiving & Quality Inspection')
    expect(i18n.t('purchasing:inspection.transitDamage')).toBe('Transit Damage / Rough Handling')
    expect(i18n.t('returns:rma.conditionGood')).toBe('Good / Resellable (Unopened)')
    expect(i18n.t('transfers:requests.newTransfer')).toBe('Initiate Stock Transfer')
    expect(i18n.t('warehouse:serviceBranch.title')).toBe('Branch Service Authorizations')
    expect(i18n.t('inventory:batchesPage.registerBatch')).toBe('Register New Production / Supplier Batch')
    expect(i18n.t('pos:registers.createRegister')).toBe('Create Cash Register')
    expect(i18n.t('stockBalance:grid.onHandQty')).toBe('Physical On-Hand')
    expect(i18n.t('stockCount:discrepancies.totalDiscrepancy')).toBe('Total Discrepancy Value')
    expect(i18n.t('suppliers:fields.primaryContact')).toBe('Primary Contact')
    expect(i18n.t('finance:tax.vatRate')).toBe('Standard Egyptian VAT (14%)')
    expect(i18n.t('fulfillment:title')).toBe('Fulfillment & Shipment Management')
    expect(i18n.t('fulfillment:statuses.READY_FOR_DISPATCH')).toBe('Ready for Dispatch')
    expect(i18n.t('fulfillment:actions.postGoodsIssue')).toBe('Post Goods Issue')
    expect(i18n.t('units:unitsList.conversionFactor')).toBe('Conversion Multiplier to Base')

    // Arabic assertions
    await i18n.changeLanguage('ar')
    expect(i18n.t('auth:firstLogin.title')).toBe('تعيين كلمة مرور دائمة')
    expect(i18n.t('documents:templates.configTitle')).toBe('تكوين قالب طباعة المستند')
    expect(i18n.t('organization:warehouseRouting.storeOutlet')).toBe('منفذ البيع')
    expect(i18n.t('payments:aging.daysOver90')).toBe('>90 يوماً (متعثر)')
    expect(i18n.t('pricing:precedenceTiers.tier1')).toContain('1. عقد عميل محدد')
    expect(i18n.t('promotions:campaigns.newCampaign')).toBe('إنشاء حملة كوبونات جديدة')
    expect(i18n.t('purchasing:inspection.modalTitle')).toBe('استلام الرصيف وفحص الجودة الفني')
    expect(i18n.t('purchasing:inspection.transitDamage')).toBe('تلف أثناء الشحن والنقل')
    expect(i18n.t('returns:rma.conditionGood')).toBe('ممتاز / قابل لإعادة البيع (غير مفتوح)')
    expect(i18n.t('transfers:requests.newTransfer')).toBe('بدء تحويل مخزني جديد')
    expect(i18n.t('warehouse:serviceBranch.title')).toBe('تفويضات خدمة المستودع للفروع')
    expect(i18n.t('inventory:batchesPage.registerBatch')).toBe('تسجيل تشغيلة / دفعة توريد جديدة')
    expect(i18n.t('pos:registers.createRegister')).toBe('إنشاء خزينة نقدية جديدة')
    expect(i18n.t('stockBalance:grid.onHandQty')).toBe('الرصيد الفعلي المتوفر')
    expect(i18n.t('stockCount:discrepancies.totalDiscrepancy')).toBe('إجمالي قيمة الفروقات')
    expect(i18n.t('suppliers:fields.primaryContact')).toBe('جهة الاتصال الرئيسية')
    expect(i18n.t('finance:tax.vatRate')).toBe('ضريبة القيمة المضافة المصرية القياسية (14%)')
    expect(i18n.t('fulfillment:title')).toBe('إدارة التنفيذ والشحن')
    expect(i18n.t('fulfillment:statuses.READY_FOR_DISPATCH')).toBe('جاهز للترحيل')
    expect(i18n.t('fulfillment:actions.postGoodsIssue')).toBe('ترحيل إخراج البضاعة')
    expect(i18n.t('units:unitsList.conversionFactor')).toBe('معامل التحويل للوحدة الأساسية')
  })
})
