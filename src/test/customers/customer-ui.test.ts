/**
 * UI Components, Form Schemas, Zustand Store, i18n, and RBAC Screen Coverage Tests
 * Feature: 018-customer-management (T064)
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, beforeEach } from 'vitest';
import i18n from '@/lib/i18n';
import {
  CreateCustomerInputSchema,
  CustomerGroupInputSchema,
  CustomerSettingsInputSchema,
  CustomerTagInputSchema,
  MergeCustomersInputSchema,
} from '@/modules/customers/schemas/customer.schema';
import { useCustomerUIStore } from '@/modules/customers/stores/customer-ui.store';
import {
  CustomerApprovalBadge,
  CustomerCreditHoldBadge,
  CustomerStatusBadge,
  CustomerTypeBadge,
  CustomerWalkinBadge,
} from '@/modules/customers/components/CustomerStatusBadge';
import { STANDARD_MODULES } from '@/modules/rbac/registry/modules.registry';
import { STANDARD_PERMISSIONS } from '@/modules/rbac/registry/permissions.catalog';
import { STANDARD_SCREENS } from '@/modules/rbac/registry/screens.registry';

describe('T064: Customer UI Components, Stores, Schemas, and RBAC Screens', () => {
  beforeEach(() => {
    useCustomerUIStore.getState().resetFilters();
  });

  it('1. Renders customer status, approval, type, walk-in, and credit hold badges in EN and AR', async () => {
    await i18n.changeLanguage('en');
    const enHtml = renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          'div',
          null,
          React.createElement(CustomerStatusBadge, { status: 'ACTIVE' }),
          React.createElement(CustomerApprovalBadge, { approvalStatus: 'PENDING' }),
          React.createElement(CustomerTypeBadge, { customerType: 'BUSINESS' }),
          React.createElement(CustomerWalkinBadge, null),
          React.createElement(CustomerCreditHoldBadge, null)
        )
      )
    );

    expect(enHtml).toContain('Active');
    expect(enHtml).toContain('Pending Approval');
    expect(enHtml).toContain('Business');
    expect(enHtml).toContain('Credit Hold');

    await i18n.changeLanguage('ar');
    const arHtml = renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          'div',
          null,
          React.createElement(CustomerStatusBadge, { status: 'BLOCKED' }),
          React.createElement(CustomerTypeBadge, { customerType: 'INDIVIDUAL' })
        )
      )
    );

    expect(arHtml).toContain('محظور');
    expect(arHtml).toContain('فرد');
    await i18n.changeLanguage('en');
  });

  it('2. Updates and resets directory filter state cleanly via Zustand store', () => {
    const store = useCustomerUIStore.getState();
    store.setPage(4);
    store.setSearch('Omar');
    expect(useCustomerUIStore.getState().search).toBe('Omar');
    expect(useCustomerUIStore.getState().page).toBe(1);

    useCustomerUIStore.getState().setCustomerType('BUSINESS');
    useCustomerUIStore.getState().setStatus('BLOCKED');
    useCustomerUIStore.getState().setActiveDetailTab('credit');

    expect(useCustomerUIStore.getState().customerType).toBe('BUSINESS');
    expect(useCustomerUIStore.getState().status).toBe('BLOCKED');
    expect(useCustomerUIStore.getState().activeDetailTab).toBe('credit');

    useCustomerUIStore.getState().resetFilters();
    expect(useCustomerUIStore.getState().search).toBe('');
    expect(useCustomerUIStore.getState().customerType).toBe('ALL');
    expect(useCustomerUIStore.getState().status).toBe('ALL');
  });

  it('3. Validates CreateCustomer, Group, Tag, Merge, and Settings Zod schemas accurately', () => {
    const validIndividual = CreateCustomerInputSchema.safeParse({
      customerType: 'INDIVIDUAL',
      displayName: 'Salma Hassan',
      phone: '+20 100 555 1234',
      individualDetails: {
        firstName: 'Salma',
        lastName: 'Hassan',
      },
    });
    expect(validIndividual.success).toBe(true);

    const invalidSameMerge = MergeCustomersInputSchema.safeParse({
      sourceCustomerId: '10',
      masterCustomerId: '10',
      reason: 'Duplicate entry cleanup',
    });
    expect(invalidSameMerge.success).toBe(false);

    const validGroup = CustomerGroupInputSchema.safeParse({
      code: 'VIP_TIER',
      name: 'VIP Tier',
      discountPercent: '10.00',
      allowCreditSales: true,
      defaultCreditLimit: '50000.0000',
      priority: 1,
    });
    expect(validGroup.success).toBe(true);

    const validTag = CustomerTagInputSchema.safeParse({
      tagCode: 'VIP',
      name: 'VIP',
      color: '#2563eb',
    });
    expect(validTag.success).toBe(true);

    const validSettings = CustomerSettingsInputSchema.safeParse({
      approvalRequired: false,
      phoneRequired: true,
      emailRequired: false,
      groupRequired: false,
      duplicatePhoneCheck: 'WARNING',
      duplicateEmailCheck: 'DISABLED',
      duplicateTaxNumberCheck: 'BLOCK',
      allowDuplicateOverride: true,
      autoCodeEnabled: true,
      creditEnabled: true,
      creditApprovalRequired: true,
      addressRequiredForDelivery: true,
      defaultGroupId: null,
    });
    expect(validSettings.success).toBe(true);
  });

  it('4. Registers customers module, 39 granular permissions, and 14 screens in RBAC catalogs', () => {
    const mod = STANDARD_MODULES.find((m) => m.key === 'customers');
    expect(mod).toBeDefined();

    const customerPerms = STANDARD_PERMISSIONS.filter((p) => p.key.startsWith('customers.'));
    expect(customerPerms.length).toBeGreaterThanOrEqual(39);

    const customerScreens = STANDARD_SCREENS.filter((s) => s.moduleKey === 'customers');
    const expectedRoutes = [
      '/customers',
      '/customers/create',
      '/customers/$customerId',
      '/customers/$customerId/edit',
      '/customers/groups',
      '/customers/groups/create',
      '/customers/groups/$groupId',
      '/customers/tags',
      '/customers/credit',
      '/customers/credit-approvals',
      '/customers/merge',
      '/customers/import-export',
      '/customers/reports',
      '/customers/settings',
    ];
    for (const route of expectedRoutes) {
      expect(customerScreens.some((s) => s.routePath === route)).toBe(true);
    }
  });
});
