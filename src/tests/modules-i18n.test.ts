import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/lib/i18n'
import arMain from '@/lib/i18n/locales/ar.json'
import enMain from '@/lib/i18n/locales/en.json'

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
    expect(i18n.t('inventory:batchesPage.registerBatch')).toBe(
      'Register New Production / Supplier Batch',
    )
    expect(i18n.t('pos:registers.createRegister')).toBe('Create Cash Register')
    expect(i18n.t('stockBalance:grid.onHandQty')).toBe('Physical On-Hand')
    expect(i18n.t('stockCount:discrepancies.totalDiscrepancy')).toBe('Total Discrepancy Value')
    expect(i18n.t('suppliers:fields.primaryContact')).toBe('Primary Contact')
    expect(i18n.t('finance:tax.vatRate')).toBe('Standard Egyptian VAT (14%)')
    expect(i18n.t('fulfillment:title')).toBe('Fulfillment & Shipment Management')
    expect(i18n.t('fulfillment:statuses.READY_FOR_DISPATCH')).toBe('Ready for Dispatch')
    expect(i18n.t('fulfillment:actions.postGoodsIssue')).toBe('Post Goods Issue')
    expect(i18n.t('fulfillment:pages.dashboard.title')).toBe(
      'Fulfillment & Logistics Command Center',
    )
    expect(i18n.t('fulfillment:pages.fleetbase.title')).toBe('Fleetbase Fleet Hub')
    expect(i18n.t('fulfillment:errorBoundary.defaultTitle')).toBe(
      'Fulfillment Operational Discrepancy',
    )
    expect(i18n.t('fulfillment:priorities.URGENT')).toBe('Urgent')
    expect(i18n.t('fulfillment:pages.shipments.toasts.syncedCount', { count: 3 })).toBe(
      'Synced 3 shipment(s)',
    )
    expect(i18n.t('units:unitsList.conversionFactor')).toBe('Conversion Multiplier to Base')
    expect(i18n.t('pos:opsRoutes.index.headerTitle')).toBe('POS Terminal Cashier')
    expect(i18n.t('sales-channels:seo.indexTitle')).toBe('Sales Channels Directory')
    expect(i18n.t('sales-channels:orderStatuses.PARTIALLY_FULFILLED')).toBe('Partially Fulfilled')
    expect(i18n.t('sales-channels:paymentMethods.MOBILE_WALLET')).toBe('Mobile Wallet')
    expect(i18n.t('sales-channels:priceListTypes.WHOLESALE')).toBe('Wholesale')
    expect(i18n.t('sales:statuses.PENDING_APPROVAL')).toBe('Pending Approval')
    expect(i18n.t('sales:actions.createOrder')).toBe('Create Sales Order')
    expect(i18n.t('refunds:seo.dashboardTitle')).toBe('Refunds Dashboard')
    expect(i18n.t('lookups.hub.title')).toBe('Foundational Master Data & Lookups')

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
    expect(i18n.t('fulfillment:pages.dashboard.title')).toBe('مركز قيادة التنفيذ واللوجستيات')
    expect(i18n.t('fulfillment:pages.fleetbase.title')).toBe('مركز أسطول Fleetbase')
    expect(i18n.t('fulfillment:errorBoundary.defaultTitle')).toBe('خلل تشغيلي في قسم التنفيذ')
    expect(i18n.t('fulfillment:priorities.URGENT')).toBe('عاجلة')
    expect(i18n.t('fulfillment:pages.shipments.toasts.syncedCount', { count: 3 })).toBe(
      'تمت مزامنة 3 شحنة',
    )
    expect(i18n.t('units:unitsList.conversionFactor')).toBe('معامل التحويل للوحدة الأساسية')
    expect(i18n.t('pos:opsRoutes.index.headerTitle')).toBe('كاشير جهاز نقطة البيع')
    expect(i18n.t('sales-channels:seo.indexTitle')).toBe('دليل قنوات البيع')
    expect(i18n.t('sales-channels:orderStatuses.PARTIALLY_FULFILLED')).toBe('منفذ جزئياً')
    expect(i18n.t('sales-channels:paymentMethods.MOBILE_WALLET')).toBe('محفظة إلكترونية')
    expect(i18n.t('sales-channels:priceListTypes.WHOLESALE')).toBe('جملة')
    expect(i18n.t('sales:statuses.PENDING_APPROVAL')).toBe('بانتظار الاعتماد')
    expect(i18n.t('sales:actions.createOrder')).toBe('إنشاء أمر مبيعات')
    expect(i18n.t('refunds:seo.dashboardTitle')).toBe('لوحة المرتجعات والاسترداد')
    expect(i18n.t('lookups.hub.title')).toBe('البيانات المرجعية الرئيسية والسجلات')
  })

  it('should enforce EN/AR leaf symmetry, non-empty strings, placeholder parity, and namespace hygiene across translated modules', () => {
    function flattenLeaves(obj: Record<string, unknown>, prefix = ''): Record<string, unknown> {
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(obj)) {
        const fullKey = prefix ? `${prefix}.${k}` : k
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
          Object.assign(out, flattenLeaves(v as Record<string, unknown>, fullKey))
        } else {
          out[fullKey] = v
        }
      }
      return out
    }

    function extractPlaceholders(str: string): string[] {
      const vars = new Set<string>()
      const re = /\{\{([A-Za-z0-9_]+)\}\}/g
      let m: RegExpExecArray | null
      while ((m = re.exec(str)) !== null) vars.add(m[1])
      return [...vars].sort()
    }

    const targets: Array<{
      name: string
      en: Record<string, unknown>
      ar: Record<string, unknown>
    }> = [
      {
        name: 'refunds',
        en: (i18n.getResourceBundle('en', 'refunds') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'refunds') || {}) as Record<string, unknown>,
      },
      {
        name: 'stores',
        en: (i18n.getResourceBundle('en', 'stores') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'stores') || {}) as Record<string, unknown>,
      },
      {
        name: 'warehouse',
        en: (i18n.getResourceBundle('en', 'warehouse') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'warehouse') || {}) as Record<string, unknown>,
      },
      {
        name: 'sales',
        en: (i18n.getResourceBundle('en', 'sales') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'sales') || {}) as Record<string, unknown>,
      },
      {
        name: 'sales-channels',
        en: (i18n.getResourceBundle('en', 'sales-channels') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'sales-channels') || {}) as Record<string, unknown>,
      },
      {
        name: 'pos',
        en: (i18n.getResourceBundle('en', 'pos') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'pos') || {}) as Record<string, unknown>,
      },
      {
        name: 'fulfillment',
        en: (i18n.getResourceBundle('en', 'fulfillment') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'fulfillment') || {}) as Record<string, unknown>,
      },
      {
        name: 'lookups',
        en: (enMain.lookups || {}) as Record<string, unknown>,
        ar: (arMain.lookups || {}) as Record<string, unknown>,
      },
      {
        name: 'auth',
        en: (i18n.getResourceBundle('en', 'auth') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'auth') || {}) as Record<string, unknown>,
      },
      {
        name: 'admin',
        en: (i18n.getResourceBundle('en', 'admin') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'admin') || {}) as Record<string, unknown>,
      },
      {
        name: 'returns',
        en: (i18n.getResourceBundle('en', 'returns') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'returns') || {}) as Record<string, unknown>,
      },
      {
        name: 'stockBalance',
        en: (i18n.getResourceBundle('en', 'stockBalance') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'stockBalance') || {}) as Record<string, unknown>,
      },
      {
        name: 'suppliers',
        en: (i18n.getResourceBundle('en', 'suppliers') || {}) as Record<string, unknown>,
        ar: (i18n.getResourceBundle('ar', 'suppliers') || {}) as Record<string, unknown>,
      },
    ]

    for (const target of targets) {
      const enFlat = flattenLeaves(target.en)
      const arFlat = flattenLeaves(target.ar)
      const enKeys = Object.keys(enFlat).sort()
      const arKeys = Object.keys(arFlat).sort()

      expect(enKeys.length, `${target.name} should have translation leaves`).toBeGreaterThan(0)
      expect(
        enKeys.filter((k) => !(k in arFlat)),
        `${target.name} has keys missing in AR`,
      ).toEqual([])
      expect(
        arKeys.filter((k) => !(k in enFlat)),
        `${target.name} has keys missing in EN`,
      ).toEqual([])

      const emptyEn = enKeys.filter(
        (k) => typeof enFlat[k] !== 'string' || String(enFlat[k]).trim() === '',
      )
      const emptyAr = arKeys.filter(
        (k) => typeof arFlat[k] !== 'string' || String(arFlat[k]).trim() === '',
      )
      expect(emptyEn, `${target.name} has empty EN leaves`).toEqual([])
      expect(emptyAr, `${target.name} has empty AR leaves`).toEqual([])

      const placeholderDiffs = enKeys.filter(
        (k) =>
          JSON.stringify(extractPlaceholders(String(enFlat[k]))) !==
          JSON.stringify(extractPlaceholders(String(arFlat[k]))),
      )
      expect(
        placeholderDiffs,
        `${target.name} has EN/AR interpolation placeholder mismatches`,
      ).toEqual([])
    }

    const posTopLevelKeys = [
      'opsSeo',
      'opsRoutes',
      'adminSeo',
      'adminRoutes',
      'adminCore',
      'adminExt',
      'existingAudit',
      'cartOps',
      'registerOps',
      'checkout',
    ]
    const leakedEn = posTopLevelKeys.filter((k) => k in (enMain as Record<string, unknown>))
    const leakedAr = posTopLevelKeys.filter((k) => k in (arMain as Record<string, unknown>))
    expect(leakedEn, 'POS keys must not leak into lib/i18n/locales/en.json').toEqual([])
    expect(leakedAr, 'POS keys must not leak into lib/i18n/locales/ar.json').toEqual([])
  })

  it('should resolve every static literal translation key across refunds, lookups, sales-channels, and pos modules in EN and AR', () => {
    const ROOT = process.cwd()

    function walkTsx(dirRel: string): string[] {
      const full = path.join(ROOT, dirRel)
      const out: string[] = []
      for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
        const p = path.join(full, entry.name)
        if (entry.isDirectory()) {
          out.push(...walkTsx(path.relative(ROOT, p)))
        } else if (p.endsWith('.tsx')) {
          out.push(p)
        }
      }
      return out
    }

    function resolveDotKey(bundle: Record<string, unknown>, dotKey: string): unknown {
      let cur: unknown = bundle
      for (const seg of dotKey.split('.')) {
        if (!cur || typeof cur !== 'object' || !(seg in cur)) return undefined
        cur = (cur as Record<string, unknown>)[seg]
      }
      return cur
    }

    const scannedDirs = [
      'src/routes/refunds',
      'src/modules/refunds/components',
      'src/routes/lookups',
      'src/components/lookups',
      'src/modules/organization/components',
      'src/modules/warehouse/components',
      'src/routes/sales',
      'src/modules/sales/components',
      'src/routes/sales-channels',
      'src/modules/sales-channels/components',
      'src/routes/pos',
      'src/modules/pos/components',
      'src/routes/fulfillment',
      'src/modules/fulfillment/components',
      'src/routes/auth',
      'src/modules/auth/components',
      'src/routes/admin',
      'src/routes/returns',
      'src/modules/returns/components',
      'src/routes/stock-balance',
      'src/modules/stock-balance/components',
      'src/routes/suppliers',
      'src/modules/suppliers/components',
    ]

    const filesWithoutI18n: string[] = []
    const unresolved: string[] = []
    const refundsProseTernaries: string[] = []
    const allowedLocaleTernaries =
      /^isAr\s*\?\s*['"](?:rtl|ltr|ar-EG|ar-SA|en-US)['"]\s*:\s*['"](?:rtl|ltr|ar-EG|ar-SA|en-US)['"]$/

    for (const dir of scannedDirs) {
      for (const file of walkTsx(dir)) {
        const rel = path.relative(ROOT, file).replace(/\\/g, '/')
        const src = fs.readFileSync(file, 'utf8')

        const hasI18n =
          /\buseTranslation\s*\(/.test(src) ||
          /\bi18n(?:Instance)?\.t\s*\(/.test(src) ||
          /\buseLanguage\s*\(/.test(src)
        const isBarrelFile =
          !/<[A-Za-z>]/.test(src) && !/\buse[A-Z]\w*\s*\(/.test(src) && /\bexport\b/.test(src)
        if (!isBarrelFile && !hasI18n) filesWithoutI18n.push(rel)

        if (dir === 'src/modules/refunds/components') {
          const matches =
            src.match(/\bisAr\s*\?\s*['"`][^'"`]+['"`]\s*:\s*['"`][^'"`]+['"`]/g) || []
          for (const m of matches) {
            if (!allowedLocaleTernaries.test(m)) refundsProseTernaries.push(`${rel}: ${m}`)
          }
        }

        const nsMatch = /\buseTranslation\s*\(\s*(?:\[\s*['"]([^'"]+)['"]|['"]([^'"]+)['"])/.exec(
          src,
        )
        const defaultNs = nsMatch ? nsMatch[1] || nsMatch[2] : 'translation'

        const callRe = /\b(t|i18n(?:Instance)?\.t)\s*\(\s*(['"])([^'"\n]+)\2/g
        let cm: RegExpExecArray | null
        while ((cm = callRe.exec(src)) !== null) {
          const fnName = cm[1]
          const rawKey = cm[3]
          let ns = fnName === 't' ? defaultNs : 'translation'
          let key = rawKey
          if (rawKey.includes(':')) {
            const idx = rawKey.indexOf(':')
            ns = rawKey.slice(0, idx)
            key = rawKey.slice(idx + 1)
          }

          const enBundle = (i18n.getResourceBundle('en', ns) || {}) as Record<string, unknown>
          const arBundle = (i18n.getResourceBundle('ar', ns) || {}) as Record<string, unknown>
          const hasValidString = (bundle: Record<string, unknown>, targetKey: string): boolean => {
            const direct = resolveDotKey(bundle, targetKey)
            if (typeof direct === 'string' && direct.trim().length > 0) return true
            const one = resolveDotKey(bundle, `${targetKey}_one`)
            const other = resolveDotKey(bundle, `${targetKey}_other`)
            return (
              typeof one === 'string' &&
              one.trim().length > 0 &&
              typeof other === 'string' &&
              other.trim().length > 0
            )
          }

          if (!hasValidString(enBundle, key)) {
            unresolved.push(`${rel} [EN ${ns}:${key}]`)
          }
          if (!hasValidString(arBundle, key)) {
            unresolved.push(`${rel} [AR ${ns}:${key}]`)
          }
        }
      }
    }

    expect(filesWithoutI18n, 'Every translated module component/route must hook into i18n').toEqual(
      [],
    )
    expect(
      refundsProseTernaries,
      'Refunds components must not keep inline isAr UI copy ternaries',
    ).toEqual([])
    expect(
      unresolved,
      'Every static literal translation key must resolve in both EN and AR',
    ).toEqual([])
  })
})
