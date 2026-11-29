import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect, beforeEach } from 'vitest'
import i18n from '@/lib/i18n'
import { useTheme } from '@/lib/theme/useTheme'

describe('i18n & Navigation Translations', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('should initialize with English by default and have valid translations', () => {
    expect(i18n.t('nav.dashboard')).toBe('Dashboard')
    expect(i18n.t('nav.inventory')).toBe('Inventory Overview')
    expect(i18n.t('nav.restaurantPos')).toBe('POS Terminal')
    expect(i18n.t('nav.sectionPurchasing')).toBe('Purchasing & Procurement')
    expect(i18n.t('nav.purchaseOrders')).toBe('Purchase Orders')
    expect(i18n.t('navbar.searchPlaceholder')).toContain('Ctrl+K')
    expect(i18n.t('user.role')).toBe('SUPER_ADMIN')
  })

  it('should switch to Arabic and return accurate Arabic translations', async () => {
    await i18n.changeLanguage('ar')
    expect(i18n.t('nav.dashboard')).toBe('لوحة المؤشرات')
    expect(i18n.t('nav.inventory')).toBe('نظرة شاملة على المخزون')
    expect(i18n.t('nav.restaurantPos')).toBe('نقطة البيع (POS)')
    expect(i18n.t('nav.sectionPurchasing')).toBe('المشتريات والتوريد')
    expect(i18n.t('nav.purchaseOrders')).toBe('أوامر الشراء')
    expect(i18n.t('navbar.theme')).toBe('المظهر')
    expect(i18n.t('navbar.language')).toBe('اللغة')
    expect(i18n.t('user.role')).toBe('مدير أعلى')
  })

  it('should have matching translation keys in both English and Arabic catalogs', () => {
    const enBundle = i18n.getResourceBundle('en', 'translation') || {}
    const arBundle = i18n.getResourceBundle('ar', 'translation') || {}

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

    const enLeaves = getLeafKeys(enBundle).sort()
    const arLeaves = getLeafKeys(arBundle).sort()

    const missingInAr = enLeaves.filter((k) => !arLeaves.includes(k))
    const missingInEn = arLeaves.filter((k) => !enLeaves.includes(k))

    expect(missingInAr).toEqual([])
    expect(missingInEn).toEqual([])
    expect(enLeaves.length).toBeGreaterThan(100)
  })

  it('should have complete translations for admin, employees, and security modules in both languages', async () => {
    // English assertions
    await i18n.changeLanguage('en')
    expect(i18n.t('admin.settings.title')).toBe('System Configuration')
    expect(i18n.t('admin.enterpriseTitle')).toBe('Enterprise Administration & Companies')
    expect(i18n.t('admin.editCompany')).toBe('Edit Company')
    expect(i18n.t('employees.directoryTitle')).toBe('Staff & Employee Directory')
    expect(i18n.t('employees.wizard.title')).toBe('Invite New Employee')
    expect(i18n.t('security.title')).toBe('Security & Access Governance')
    expect(i18n.t('security.matrix.title')).toBe('Role-Permission Matrix')
    expect(i18n.t('security.roles.title')).toBe('Roles Management')
    expect(i18n.t('security.assignments.title')).toBe('Role Assignments')
    expect(i18n.t('security.approvalPolicies.title')).toBe('Approval Policies & Governance')
    expect(i18n.t('security.overrides.title')).toBe('User Permission Overrides')
    expect(i18n.t('security.modules.title')).toBe('System Modules Registry')
    expect(i18n.t('security.screens.title')).toBe('Screen & Route Registry')
    expect(i18n.t('security.userProfile.rolesKpi')).toBe('Roles')

    // Arabic assertions
    await i18n.changeLanguage('ar')
    expect(i18n.t('admin.settings.title')).toBe('إعدادات النظام')
    expect(i18n.t('admin.enterpriseTitle')).toBe('إدارة المؤسسة والشركات')
    expect(i18n.t('admin.editCompany')).toBe('تعديل بيانات الشركة')
    expect(i18n.t('employees.directoryTitle')).toBe('دليل الموظفين وكادر العمل')
    expect(i18n.t('employees.wizard.title')).toBe('دعوة موظف جديد')
    expect(i18n.t('security.title')).toBe('الأمان وحوكمة الوصول')
    expect(i18n.t('security.matrix.title')).toBe('مصفوفة الأدوار والصلاحيات')
    expect(i18n.t('security.roles.title')).toBe('إدارة الأدوار')
    expect(i18n.t('security.assignments.title')).toBe('تعيينات الأدوار')
    expect(i18n.t('security.approvalPolicies.title')).toBe('سياسات الاعتماد والحوكمة')
    expect(i18n.t('security.overrides.title')).toBe('تجاوزات صلاحيات المستخدمين')
    expect(i18n.t('security.modules.title')).toBe('سجل وحدات النظام')
    expect(i18n.t('security.screens.title')).toBe('سجل الشاشات والمسارات')
    expect(i18n.t('security.userProfile.rolesKpi')).toBe('الأدوار')
  })

  it('should have complete translations for fulfillment sidebar navigation in EN and AR', async () => {
    await i18n.changeLanguage('en')
    expect(i18n.t('nav.sectionFulfillment')).toBe('Fulfillment & Delivery')
    expect(i18n.t('nav.fulfillmentDashboard')).toBe('Fulfillment Dashboard')
    expect(i18n.t('nav.fulfillmentAllocation')).toBe('Warehouse Allocation')
    expect(i18n.t('nav.fulfillmentPicking')).toBe('Picking Waves')
    expect(i18n.t('nav.fulfillmentPacking')).toBe('Packing Stations')
    expect(i18n.t('nav.fulfillmentShipments')).toBe('Shipment Management')
    expect(i18n.t('nav.fulfillmentDispatch')).toBe('Dispatch Center')
    expect(i18n.t('nav.fulfillmentPickup')).toBe('Customer Pickups')
    expect(i18n.t('nav.fulfillmentTracking')).toBe('Live Fleet Tracking')
    expect(i18n.t('nav.fulfillmentReview')).toBe('Delivery Reviews')
    expect(i18n.t('nav.fulfillmentExceptions')).toBe('Exceptions Queue')

    await i18n.changeLanguage('ar')
    expect(i18n.t('nav.sectionFulfillment')).toBe('التنفيذ والتوصيل')
    expect(i18n.t('nav.fulfillmentDashboard')).toBe('لوحة التنفيذ والشحن')
    expect(i18n.t('nav.fulfillmentAllocation')).toBe('تخصيص المستودعات')
    expect(i18n.t('nav.fulfillmentPicking')).toBe('موجات الانتقاء')
    expect(i18n.t('nav.fulfillmentPacking')).toBe('محطات التعبئة')
    expect(i18n.t('nav.fulfillmentShipments')).toBe('إدارة الشحنات')
    expect(i18n.t('nav.fulfillmentDispatch')).toBe('مركز الترحيل والتسليم')
    expect(i18n.t('nav.fulfillmentPickup')).toBe('استلام العملاء')
    expect(i18n.t('nav.fulfillmentTracking')).toBe('تتبع الأسطول المباشر')
    expect(i18n.t('nav.fulfillmentReview')).toBe('مراجعة إثباتات التسليم')
    expect(i18n.t('nav.fulfillmentExceptions')).toBe('قائمة الاستثناءات')
  })

  it('should resolve every nav.* key referenced in AppSidebar.tsx for both EN and AR', () => {
    const sidebarPath = path.resolve(process.cwd(), 'src/components/layout/AppSidebar.tsx')
    const sidebarSource = fs.readFileSync(sidebarPath, 'utf8')
    const keyMatches = [
      ...sidebarSource.matchAll(/(?:titleKey|labelKey|tooltipKey):\s*['"](nav\.[^'"]+)['"]/g),
    ].map((match) => match[1])
    const uniqueKeys = [...new Set(keyMatches)]

    expect(uniqueKeys.length).toBeGreaterThan(0)

    const missingInEn: string[] = []
    const missingInAr: string[] = []

    for (const key of uniqueKeys) {
      if (!i18n.exists(key, { lng: 'en' }) || i18n.t(key, { lng: 'en' }) === key) {
        missingInEn.push(key)
      }
      if (!i18n.exists(key, { lng: 'ar' }) || i18n.t(key, { lng: 'ar' }) === key) {
        missingInAr.push(key)
      }
    }

    expect(missingInEn).toEqual([])
    expect(missingInAr).toEqual([])
  })
})

describe('Theme State Management', () => {
  it('should toggle theme mode correctly', () => {
    const store = useTheme.getState()

    store.setTheme('light')
    expect(useTheme.getState().theme).toBe('light')

    store.setTheme('dark')
    expect(useTheme.getState().theme).toBe('dark')

    store.setTheme('system')
    expect(useTheme.getState().theme).toBe('system')
  })
})

