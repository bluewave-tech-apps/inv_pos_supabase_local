# RBAC Permission Matrix & Screen Registry: Feature 023

**Module**: `taxes` (existing module `id: 17` in `src/modules/rbac/registry/modules.registry.ts`, updated to `isNavVisible: true`, `routePrefix: '/taxes'`).  
**Seeding Rules**: Idempotent `INSERT ... ON CONFLICT (key) DO UPDATE` for `permissions`; conservative `INSERT ... ON CONFLICT (role_id, permission_id) DO NOTHING` for baseline `role_permissions`; never reset customized role permissions or user `GRANT`/`DENY` overrides.

---

## 1. Complete 26-Permission Catalog

| # | Permission Key | Resource | Action | Sensitivity | Mapped Screen(s) |
|---|---|---|---|---|---|
| 1 | `taxes.view` | `taxes` | `view` | STANDARD | `taxes.list`, `taxes.detail` |
| 2 | `taxes.create` | `taxes` | `create` | ELEVATED | `taxes.create` |
| 3 | `taxes.update` | `taxes` | `update` | ELEVATED | `taxes.edit` |
| 4 | `taxes.deactivate` | `taxes` | `deactivate` | SENSITIVE | `taxes.list`, `taxes.edit` |
| 5 | `tax_rates.view` | `tax_rates` | `view` | STANDARD | `taxes.rates` |
| 6 | `tax_rates.create` | `tax_rates` | `create` | ELEVATED | `taxes.rates` |
| 7 | `tax_rates.update` | `tax_rates` | `update` | SENSITIVE | `taxes.rates` |
| 8 | `tax_groups.view` | `tax_groups` | `view` | STANDARD | `taxes.groups` |
| 9 | `tax_groups.manage` | `tax_groups` | `manage` | ELEVATED | `taxes.groups` |
| 10 | `tax_rules.view` | `tax_rules` | `view` | STANDARD | `taxes.rules` |
| 11 | `tax_rules.create` | `tax_rules` | `create` | ELEVATED | `taxes.rules` |
| 12 | `tax_rules.update` | `tax_rules` | `update` | ELEVATED | `taxes.rules` |
| 13 | `tax_rules.approve` | `tax_rules` | `approve` | CRITICAL | `taxes.rules` |
| 14 | `tax_assignments.view` | `tax_assignments` | `view` | STANDARD | `products.detail`, `products.variants` |
| 15 | `tax_assignments.manage` | `tax_assignments` | `manage` | ELEVATED | `products.detail`, `products.variants` |
| 16 | `tax_exemptions.view` | `tax_exemptions` | `view` | STANDARD | `taxes.exemptions`, `customers.detail` |
| 17 | `tax_exemptions.manage` | `tax_exemptions` | `manage` | SENSITIVE | `taxes.exemptions`, `customers.detail` |
| 18 | `tax_exemptions.approve` | `tax_exemptions` | `approve` | CRITICAL | `taxes.exemptions` |
| 19 | `tax_settings.view` | `tax_settings` | `view` | STANDARD | `taxes.settings` |
| 20 | `tax_settings.update` | `tax_settings` | `update` | CRITICAL | `taxes.settings` |
| 21 | `taxes.calculate` | `taxes` | `calculate` | STANDARD | `pos.terminal`, `sales.orders.create` |
| 22 | `tax_override.request` | `tax_override` | `request` | SENSITIVE | `pos.terminal`, `sales.orders.create` |
| 23 | `tax_override.approve` | `tax_override` | `approve` | CRITICAL | `pos.terminal`, `sales.orders.detail` |
| 24 | `tax_reports.view` | `tax_reports` | `view` | STANDARD | `taxes.reports` |
| 25 | `tax_reports.export` | `tax_reports` | `export` | SENSITIVE | `taxes.reports` |
| 26 | `tax_audit.view` | `tax_audit` | `view` | SENSITIVE | `taxes.audit` |

---

## 2. Screen Registry Additions (`src/modules/rbac/registry/screens.registry.ts`)

| Screen Key | Route Path | Required Permission | Nav Visible | Purpose |
|---|---|---|---|---|
| `taxes.list` | `/taxes` | `taxes.view` | Yes | 1. Tax List |
| `taxes.create` | `/taxes/new` | `taxes.create` | No | 2. Tax Create |
| `taxes.edit` | `/taxes/$taxId` | `taxes.view` | No | 2. Tax Edit & Detail |
| `taxes.rates` | `/taxes/rates` | `tax_rates.view` | Yes | 3. Tax Rate History |
| `taxes.groups` | `/taxes/groups` | `tax_groups.view` | Yes | 4. Tax Groups |
| `taxes.rules` | `/taxes/rules` | `tax_rules.view` | Yes | 5. Tax Rules |
| `taxes.exemptions` | `/taxes/exemptions` | `tax_exemptions.view` | Yes | 6. Tax Exemptions |
| *(Embedded)* | `/products/*` | `tax_assignments.view` | — | 7. Product Tax Assignment |
| *(Embedded)* | `/products/*` (Variant Drawer) | `tax_assignments.view` | — | 8. Variant Tax Override |
| `taxes.settings` | `/taxes/settings` | `tax_settings.view` | Yes | 9. Tax Settings |
| `taxes.reports` | `/taxes/reports` | `tax_reports.view` | Yes | 10. Tax Reports (10 report tabs) |
| `taxes.audit` | `/taxes/audit` | `tax_audit.view` | Yes | 11. Tax Audit History |

---

## 3. Baseline Role-Permission Matrix (`default-roles.ts`)

| Capability Group | `super_admin` / `system_owner` / `company_admin` | `finance_manager` / `accountant` *(if present)* / `sales_manager` | `pricing_manager` / `catalog_manager` | `pos_supervisor` / `sales_supervisor` | `pos_cashier` / `sales_representative` | `auditor` / `compliance_auditor` / `sales_auditor` |
|---|---|---|---|---|---|---|
| Tax Master & Rates (`taxes.*`, `tax_rates.*`) | All | View (`taxes.view`, `tax_rates.view`) | View | View | View (`taxes.view` via catalog) | View |
| Tax Groups & Rules (`tax_groups.*`, `tax_rules.*`) | All | View + Create/Update (`sales_manager`: view) | View + Manage Groups | View | No | View |
| Rule / Exemption / Override Approval (`*.approve`) | All | `tax_override.approve` (`sales_manager`) | No | `tax_override.approve` | No | No |
| Product & Variant Tax Assignments (`tax_assignments.*`) | All | View | View + Manage | View | View | View |
| Tax Exemptions (`tax_exemptions.*`) | All | View + Manage | View | View | View | View |
| Tax Settings (`tax_settings.*`) | All | View | View | View | No | View |
| Tax Calculation & Override Request (`taxes.calculate`, `tax_override.request`) | All | Both | `taxes.calculate` | Both | `taxes.calculate`, `tax_override.request` | `taxes.calculate` |
| Tax Reports & Audit (`tax_reports.*`, `tax_audit.view`) | All | `tax_reports.view` + `export` | `tax_reports.view` | `tax_reports.view` | No | `tax_reports.view` + `export` + `tax_audit.view` |

*(Note: Migration `20261208000003_tax_management_rbac_seed` joins `public.roles` dynamically by `key` with `ON CONFLICT DO NOTHING`, so absent optional role keys are safely skipped without error.)*
